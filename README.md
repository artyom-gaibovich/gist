<p align="center">
  <img src="docs/desktop/gist-logo.png" alt="Gist app icon" width="128">
</p>

# Gist

Turn recordings into transcripts and optional cloud notes on your Mac.

[Releases](https://github.com/artyom-gaibovich/reeltext/releases) · [Local development](#local-development) · [Report an issue](https://github.com/artyom-gaibovich/reeltext/issues)

[![Tauri](https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white)](https://tauri.app/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Rust](https://img.shields.io/badge/Rust-stable-000000?logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![SQLite](https://img.shields.io/badge/SQLite-local_storage-003B57?logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Whisper](https://img.shields.io/badge/Whisper.cpp-local_speech-7C3AED)](https://github.com/ggerganov/whisper.cpp)
[![OpenSpec](https://img.shields.io/badge/OpenSpec-specifications-6D28D9)](https://openspec.dev/)

## Contents

- [What Gist does](#what-gist-does)
- [Install on macOS](#install-on-macos)
- [Data and privacy](#data-and-privacy)
- [Built with](#built-with)
- [Local development](#local-development)
- [Builds and releases](#builds-and-releases)
- [License](#license)

## What Gist does

- Transcribe audio and video files, microphone recordings, or a single YouTube video with Whisper running on your Mac.
- Organize transcripts by course and tag, open the original speech in order, and copy a full transcript.
- Generate a note from a saved transcript or request one at intake. Choose the provider, model, and prompt for each note.
- Follow processing in the queue and retry failed steps. Completed transcripts stay accessible if note generation fails.

## Install on macOS

Gist targets Apple Silicon and macOS 15 or later. See [GitHub Releases](https://github.com/artyom-gaibovich/reeltext/releases) for available downloads and checksums. The [previous macOS preview](https://github.com/artyom-gaibovich/reeltext/releases/tag/0.3.0-preview.1) is listed under the ReelText name and uses an ad hoc signature. Gatekeeper can block that preview on another Mac.

Open the DMG and drag the app into **Applications**. On first launch, install a Whisper model in the app. The multilingual **Whisper small** model defaults to automatic language detection and takes a one-time 488 MB download. Allow microphone access if you plan to record. The DMG includes Whisper, FFmpeg and ffprobe, yt-dlp with EJS, and Deno.

## Data and privacy

Gist stores transcripts, the queue, templates, and note snapshots in local SQLite. Provider keys live in macOS Keychain. Local recognition works offline once a model is installed. Model downloads and YouTube retrieval need a network connection. Gist sends transcript text and prompt instructions to the selected provider when you explicitly request a cloud note or enable one at intake. Retrying an interrupted cloud request requires your confirmation.

If you are upgrading from ReelText, quit the old app and back up `~/Library/Application Support/com.reeltext.desktop/`. Gist uses the same folder and Keychain service. macOS may ask you to grant microphone or Keychain access again. Run one copy of the app at a time.

## Built with

| Area | Technologies |
| --- | --- |
| Desktop | [Tauri 2](https://tauri.app/), Rust, macOS Keychain |
| Interface | React 19, TypeScript, Vite, Bun |
| Local processing | [whisper.cpp](https://github.com/ggml-org/whisper.cpp), FFmpeg, yt-dlp, Deno |
| Storage | SQLite, schema v4 |
| Specifications | [OpenSpec](https://openspec.dev/) |

## Local development

Use an Apple Silicon Mac with macOS 15+, Xcode Command Line Tools, Bun, stable Rust, Python 3, and CMake. Install FFmpeg (which provides ffprobe) and Deno. With Homebrew available:

```sh
xcode-select --install # Skip if the tools are installed
brew install bun cmake ffmpeg deno
```

Install Rust through [rustup](https://rustup.rs/) and make sure `cargo` is on your PATH. Build Whisper in a separate directory:

```sh
mkdir -p "$HOME/Developer/reeltext-tools"
git clone --branch v1.8.2 --depth 1 https://github.com/ggml-org/whisper.cpp.git \
  "$HOME/Developer/reeltext-tools/whisper.cpp"
cmake -S "$HOME/Developer/reeltext-tools/whisper.cpp" \
  -B "$HOME/Developer/reeltext-tools/whisper.cpp/build" \
  -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF
cmake --build "$HOME/Developer/reeltext-tools/whisper.cpp/build" --config Release --target whisper-cli -j 4
```

Download the standalone `yt-dlp_macos` executable with EJS from [yt-dlp releases](https://github.com/yt-dlp/yt-dlp/releases) and save it as `~/.local/bin/yt-dlp` with executable permissions. The helper script needs the standalone binary with its embedded Python runtime. If you have Whisper or yt-dlp installed elsewhere, pass their absolute paths as `WHISPER_CLI` and `YT_DLP`.

From the repository root:

```sh
cd apps/desktop
bun install --frozen-lockfile
YT_DLP="$HOME/.local/bin/yt-dlp" python3 prepare-helpers.py
bun run tauri dev
```

Tauri starts Vite on port 1420 and opens the native window. A separate server is unnecessary. Use `bun run build` inside `apps/desktop` to compile the frontend on its own. Run `openspec validate --all --strict` from the repository root if you change the specs.

See the [desktop guide](docs/desktop/README.md), [project map](AGENTS.md), and [OpenSpec requirements](openspec/specs/) for more detail.

## Builds and releases

From `apps/desktop`, run `YT_DLP="$HOME/.local/bin/yt-dlp" ./package-mac.sh` after installing the dependencies above. The script stages and checks the helpers, then writes an ad hoc DMG and its SHA-256 checksum under `src-tauri/target/release/bundle/dmg/`.

For preview releases, verify the DMG and include the checksum and license materials for the exact bundled dependencies. See the [release guide](docs/desktop/release.md) and [desktop build skill](.agents/skills/desktop-build/SKILL.md).

## License

This repository currently has no project license. A license for Gist's source code and distribution is pending a decision by the owner. Bundled tools and downloaded models have their own terms. See the [redistribution checklist](docs/desktop/release.md#review-redistribution-rights) for the notices and corresponding source to prepare for a public DMG.
