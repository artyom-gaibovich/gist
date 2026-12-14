---
name: desktop-build
description: Run, build, and verify Gist on Apple Silicon macOS. Use for helper setup, Tauri development, DMG packaging, offline recognition checks, and Gist release verification and publishing.
---

# Build Gist for macOS

Use an Apple Silicon Mac with macOS 15 or newer. Locate the repository root and check [README.md](../../../README.md#local-development) for the toolchain and helper installation. Run the following build commands from `apps/desktop`. Ensure Bun and Cargo are on PATH and that the staged helpers are arm64-compatible. Use a standalone macOS yt-dlp with EJS and embedded Python.

## Development

```sh
bun install --frozen-lockfile
YT_DLP="$HOME/.local/bin/yt-dlp" python3 prepare-helpers.py
bun run tauri dev
```

Set `WHISPER_CLI` and `YT_DLP` if the binaries are elsewhere. The helper script stages executables and dylibs in the ignored `src-tauri/helpers/` directory. It rewrites library load paths and re-signs files it changes. Tauri starts Vite on port 1420.

## Package and verify a preview

1. Read the version from `src-tauri/tauri.conf.json`. Check for matching application versions in the package manifests and for existing release tags if preparing a preview for GitHub.
2. Run `bun install --frozen-lockfile`, then `YT_DLP="$HOME/.local/bin/yt-dlp" ./package-mac.sh`. The script stages helpers, builds the app, verifies signatures, architecture, linked libraries, and helper launches, then writes an ad hoc DMG with its checksum.
3. Find `Gist-<version>-arm64-local.dmg` and its `.sha256` in `src-tauri/target/release/bundle/dmg/`. From that directory verify the image with `hdiutil verify <image>` and the digest with `shasum -a 256 -c <image>.sha256`. A successful build establishes packaging on this Mac. Record any clean Mac launch check separately.

If staging fails, use `command -v`, `lipo -archs`, and `otool -L` on the reported helper. If Tauri fails before packaging, run `bun run build` for frontend diagnostics and `cargo check --locked --manifest-path src-tauri/Cargo.toml` for Rust diagnostics. Keep the bundle ID and Keychain service name stable when changing the display name so installed profiles still resolve.

## Check offline recognition

From the repository root, run `python3 docs/desktop/check-whisper.py` with the Whisper checkout and small model prepared as described in the script. It synthesizes English and Russian speech with macOS voices and checks language detection and segment order with and without network access.

## Publish a macOS release

Build the DMG from the exact release commit. Match the app version across the desktop manifests and check the intended tag in [GitHub Releases](https://github.com/artyom-gaibovich/gist/releases).

Use the next unused version for a new build. Push the release commit and target its SHA when creating the GitHub release. Update the README download link for a new stable release.

### Review redistribution rights

Record the exact bundled versions, upstream source, build configurations, licenses, and notices for helpers and their linked or embedded dependencies, including Python and SQLite. Review downloaded model terms separately. Include corresponding source, patches, and build scripts where required. Confirm the FFmpeg build flags and standalone yt-dlp archive contents for the actual release. [FFmpeg license guidance](https://ffmpeg.org/legal.html) · [yt-dlp release licensing](https://github.com/yt-dlp/yt-dlp#license)

### Verify the release artifact

1. Verify the checksum, mount the DMG, and inspect its contents. Check the bundle and release materials for build-machine paths. If a binary embeds personal paths, rebuild it with compiler path remapping and recheck the final image. When another Apple Silicon Mac is available, download through a browser and check Finder installation and launch. Record the OS, architecture, digest, and whether Gatekeeper allowed the app to open. An ad hoc signature can require a Gatekeeper exception.
2. On a first install, download the multilingual Whisper small model and transcribe a short local recording. For an upgrade, quit ReelText, back up its app data, and verify Gist opens the existing library. Check microphone and Keychain access as applicable.
3. Use `gh release create --draft --target <commit>` with the release tag, notes, DMG, SHA-256 file, and required third-party materials. Include the build version, installation instructions, and actual verification results in the notes. Check that every upload completed before publishing the draft.
4. Verify GitHub reports the expected tag, commit, and assets. Download the published DMG and checksum, run `shasum -a 256 -c`, and confirm the README download link when publishing a stable build.
