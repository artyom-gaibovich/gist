---
name: desktop-build
description: Run, build, and verify Gist on Apple Silicon macOS. Use when preparing local helpers, starting Tauri development, producing a preview DMG, or diagnosing build and packaging failures.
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
4. For a GitHub preview, follow the [release guide](../../../docs/desktop/release.md) for notes, exact source and license materials, checksum, and preview status.

If staging fails, use `command -v`, `lipo -archs`, and `otool -L` on the reported helper. If Tauri fails before packaging, run `bun run build` for frontend diagnostics and `cargo check --locked --manifest-path src-tauri/Cargo.toml` for Rust diagnostics. Keep the bundle ID and Keychain service name stable when changing the display name so installed profiles still resolve.
