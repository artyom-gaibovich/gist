# Public macOS releases

The distribution target is Apple Silicon on macOS 15 or later. [Stage 6](stage-6.md) covers the earlier ad hoc build and clean-profile test. Accept the exact public DMG on a clean Mac before publishing.

## Review redistribution rights

Review the exact release inputs. The local FFmpeg build reports GPLv3 or later and includes x264 and x265. The standalone yt-dlp archive includes EJS and a PyInstaller payload with additional license obligations. [FFmpeg license guidance](https://ffmpeg.org/legal.html) · [yt-dlp release licensing](https://github.com/yt-dlp/yt-dlp#license)

- Determine the project's distribution license with the repository owner. Record upstream versions, origin, build configuration, license texts and notices for all five helpers, their embedded components and dylibs, and the shipped Rust and JavaScript dependencies. Include embedded Python and SQLite. Review the model terms separately because model files are downloaded in the app.
- Supply exact corresponding source, patches and build scripts wherever the selected licenses require them. Make the materials available with the DMG as required by the license.
- Stage reviewed executables and dylibs in `apps/desktop/src-tauri/helpers/`. The development script can stage binaries with known provenance, rewrite their library paths and apply ad hoc signatures.
- In an external review directory, put the distribution notices and license texts in `THIRD_PARTY_NOTICES.md`. Place `SHA256SUMS` beside it. Each line contains a lowercase SHA-256, two spaces and a path. Include one line per staged `helpers/<filename>`, plus `THIRD_PARTY_NOTICES.md`, `bun.lock` and `Cargo.lock` from the desktop app. The script checks the exact reviewed inputs and embeds the notices inside the signed app. The checksum check verifies file identity.

## Build and notarize

Install the [development toolchain](README.md), import the Developer ID Application certificate with its private key into Keychain, and configure a `notarytool` Keychain profile. Keep credentials outside the repository. Choose a version that has not been used on [GitHub Releases](https://github.com/artyom-gaibovich/reeltext/releases).

```sh
export REELTEXT_SIGNING_IDENTITY='Developer ID Application: NAME (TEAMID)'
export REELTEXT_NOTARY_PROFILE='reeltext-notary'
export REELTEXT_LICENSE_REVIEW='/absolute/path/to/review'
apps/desktop/package-mac.sh --release X.Y.Z
```

Replace `X.Y.Z` with the release version. The script stamps the app, signs the helpers and app with hardened runtime, checks architecture and linked libraries, and launches all helpers with the system PATH. It signs and submits the DMG to Apple, staples and validates the accepted ticket, checks Gatekeeper and the image, then writes the DMG and SHA-256 file under `apps/desktop/src-tauri/target/release/bundle/dmg/`. [Apple packaging and testing guidance](https://developer.apple.com/documentation/xcode/packaging-mac-software-for-distribution)

The standalone yt-dlp helper needs a library validation exception to load the separately signed Python runtime extracted by its PyInstaller bootloader. The entitlement applies only to that helper.

## Verify and publish on GitHub

Create a draft in GitHub Releases from the exact pushed commit used to build the DMG. Match the Git tag to the app version. Attach the DMG, checksum and any required source assets. Download the assets with a browser on a clean Apple Silicon Mac, ideally on macOS 15. Record the OS, architecture, DMG SHA-256 and results.

1. Verify the SHA-256 and stapled ticket. With Gatekeeper enabled, open the quarantined download in Finder, drag ReelText to Applications, eject the image and launch the installed copy. Use a Mac without previous ReelText data or external development and helper tools.
2. Install multilingual Whisper small in the app and check model selection. Disconnect networking and transcribe short Russian and English fixtures with automatic language detection. Record a microphone sample. Verify the library, course and tags survive a relaunch and that the form opens above the library.
3. Reconnect and retrieve a public YouTube sample. Exercise the independent MP3 and MP4 downloads. Verify that pending work resumes on restart and that an interrupted provider request waits for explicit retry.
4. Save provider profiles and confirm their keys stay in Keychain. Use a synthetic transcript for any explicitly selected provider test and verify the configured destination and model. Confirm unchecked intake works offline. Edit a prompt template and verify the previous note still shows its original snapshot after relaunch.
5. Check the notices in `ReelText.app/Contents/Resources/` and verify access to required source assets. Publish the draft after acceptance and verify the public release downloads.

For developer testing, run `apps/desktop/package-mac.sh` without arguments. That DMG ends in `-local.dmg` and uses an ad hoc signature.
