# macOS preview releases

Gist previews target Apple Silicon on macOS 15 or later. The local packaging workflow creates an ad hoc signed DMG. Gatekeeper can block the downloaded build on another Mac, so report the installation result and any limitation on the release page.

## Build the DMG

Work from the commit intended for the release. Match the app version in the desktop manifests, and choose a new preview tag on [GitHub Releases](https://github.com/artyom-gaibovich/reeltext/releases).

```sh
cd apps/desktop
bun install --frozen-lockfile
YT_DLP="$HOME/.local/bin/yt-dlp" ./package-mac.sh
```

Set `WHISPER_CLI` or `YT_DLP` if installed elsewhere. See the [build skill](../../.agents/skills/desktop-build/SKILL.md) for staging and troubleshooting. The script runs the bundle checks and writes `Gist-<version>-arm64-local.dmg` and its SHA-256 file under `src-tauri/target/release/bundle/dmg/`.

## Review redistribution rights

Review the exact release inputs before uploading the asset. Record upstream versions, source, build configurations, licenses, and notices for the bundled helpers and dependencies. Include embedded components such as Python and SQLite. Review downloaded model terms separately. Provide corresponding source, patches, and build scripts wherever the dependency licenses require them.

The previous [ReelText macOS preview](https://github.com/artyom-gaibovich/reeltext/releases/tag/0.3.0-preview.1) shows how the DMG, checksum, and third-party material were attached. Compare the old and new release inputs before reusing those materials. The included FFmpeg build configuration and the contents of the standalone yt-dlp archive matter. [FFmpeg license guidance](https://ffmpeg.org/legal.html) · [yt-dlp release licensing](https://github.com/yt-dlp/yt-dlp#license)

## Verify and publish on GitHub

1. From the DMG directory, run `shasum -a 256 -c <image>.sha256`. Mount the image, check its contents, and verify that the app bundle opens as Gist.
2. On another Apple Silicon Mac when available, download the DMG through a browser and try the Finder installation. Record the OS, architecture, digest, and whether macOS allowed it to open.
3. For a first install, install the multilingual Whisper small model and transcribe a short local recording. For an upgrade, quit ReelText, back up its app data, then check that Gist opens the same library. Verify microphone and Keychain access as needed.
4. Prepare the GitHub prerelease against the exact pushed commit. Attach the DMG, checksum, and required third-party materials. Include the build version, installation instructions, and actual verification results in the notes. Verify the downloads after publishing.

[Stage 6](stage-6.md) records the earlier ReelText checks.
