#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"

if [[ $(uname -m) != arm64 ]]; then
    echo "Build on an Apple Silicon Mac." >&2
    exit 1
fi

release=false
config=()
if [[ $# -eq 2 && $1 == --release ]]; then
    release=true
    version=$2
    if [[ ! $version =~ ^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]]; then
        echo "Expected a new X.Y.Z release version." >&2
        exit 2
    fi
    : "${REELTEXT_SIGNING_IDENTITY:?Set the Developer ID Application certificate name}"
    : "${REELTEXT_NOTARY_PROFILE:?Set the notarytool Keychain profile}"
    : "${REELTEXT_LICENSE_REVIEW:?Set the reviewed notices and checksums directory}"
    if [[ $REELTEXT_SIGNING_IDENTITY != 'Developer ID Application: '* ]]; then
        echo "Expected a Developer ID Application identity." >&2
        exit 2
    fi
    if ! security find-identity -v -p codesigning | grep -F "\"$REELTEXT_SIGNING_IDENTITY\""; then
        echo "The requested Developer ID Application identity is unavailable." >&2
        exit 1
    fi
    python3 check-release-inputs.py "$REELTEXT_LICENSE_REVIEW"
    config=(--config "{\"version\":\"$version\"}")
elif [[ $# -eq 0 ]]; then
    python3 prepare-helpers.py
else
    echo "Usage: $0 [--release X.Y.Z]" >&2
    exit 2
fi

# This script signs both build modes explicitly after Tauri generates the app.
unset APPLE_SIGNING_IDENTITY
if "$release"; then
    bun install --frozen-lockfile
fi
bun run tauri build --bundles app ${config[@]+"${config[@]}"}
bundle="$PWD/src-tauri/target/release/bundle"
app="$bundle/macos/ReelText.app"
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT

dist="$stage/image"
mkdir "$dist"
ditto "$app" "$dist/ReelText.app"
app="$dist/ReelText.app"
helpers="$app/Contents/Resources/helpers"
built_version=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$app/Contents/Info.plist")

if "$release"; then
    [[ $built_version == "$version" ]]
    python3 check-release-inputs.py "$REELTEXT_LICENSE_REVIEW" "$helpers"
    identity=$REELTEXT_SIGNING_IDENTITY
    sign=(--force --sign "$identity" --timestamp --options runtime)
    for helper in "$helpers"/*; do
        if [[ $(basename "$helper") == yt-dlp ]]; then
            # PyInstaller extracts its separately signed Python runtime at launch.
            codesign "${sign[@]}" --entitlements YtDlp.entitlements.plist "$helper"
        else
            codesign "${sign[@]}" "$helper"
        fi
    done
    cp "$REELTEXT_LICENSE_REVIEW/THIRD_PARTY_NOTICES.md" "$app/Contents/Resources/"
    codesign "${sign[@]}" --entitlements src-tauri/Entitlements.plist "$app"
    image="ReelText-$version-arm64.dmg"
else
    codesign --force --sign - --entitlements src-tauri/Entitlements.plist "$app"
    cp Install.command "$dist/"
    image="ReelText-$built_version-arm64-local.dmg"
fi
python3 verify-bundle.py "$app"
ln -s /Applications "$dist/Applications"
mkdir -p "$bundle/dmg"
cd "$stage"
hdiutil create -format UDZO -volname ReelText -srcfolder "$dist" "$image"

if "$release"; then
    codesign --sign "$identity" --timestamp "$image"
    if ! xcrun notarytool submit "$image" --keychain-profile "$REELTEXT_NOTARY_PROFILE" --wait --output-format json > notary.json; then
        cat notary.json >&2
        exit 1
    fi
    cat notary.json
    if [[ $(python3 -c 'import json; print(json.load(open("notary.json"))["status"])') != Accepted ]]; then
        echo "Notarization failed. Inspect the submission ID above with notarytool log." >&2
        exit 1
    fi
    xcrun stapler staple "$image"
    xcrun stapler validate "$image"
    codesign --verify --strict "$image"
    spctl --assess --type open --context context:primary-signature --verbose "$image"
fi
hdiutil verify "$image"
shasum -a 256 "$image" | tee "$image.sha256"
mv "$image" "$image.sha256" "$bundle/dmg/"
echo "$bundle/dmg/$image"
