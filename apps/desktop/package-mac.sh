#!/bin/bash
# Local ad hoc build. Distribution outside the build Mac needs Developer ID.
set -euo pipefail
cd "$(dirname "$0")"
python3 prepare-helpers.py
bun run tauri build --bundles app
bundle="$PWD/src-tauri/target/release/bundle"
app="$bundle/macos/ReelText.app"
codesign --force --sign - --entitlements src-tauri/Entitlements.plist "$app"
python3 verify-bundle.py "$app"
version=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$app/Contents/Info.plist")
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
ditto "$app" "$stage/ReelText.app"
cp Install.command "$stage/"
ln -s /Applications "$stage/Applications"
mkdir -p "$bundle/dmg"
cd "$bundle/dmg"
image="ReelText-$version-arm64-local.dmg"
hdiutil create -ov -format UDZO -volname ReelText -srcfolder "$stage" "$image"
hdiutil verify "$image"
shasum -a 256 "$image" | tee "$image.sha256"
