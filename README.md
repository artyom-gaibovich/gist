# ReelText

[![Tauri](https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white)](https://tauri.app/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Rust](https://img.shields.io/badge/Rust-stable-000000?logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![SQLite](https://img.shields.io/badge/SQLite-local_storage-003B57?logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Whisper](https://img.shields.io/badge/Whisper.cpp-local_speech-7C3AED)](https://github.com/ggerganov/whisper.cpp)
[![OpenSpec](https://img.shields.io/badge/OpenSpec-specifications-6D28D9)](https://openspec.dev/)

ReelText is a macOS app for turning local audio and video, microphone recordings, and YouTube videos into transcripts. It organizes transcripts by course and tag and can generate notes using a provider and prompt you choose.

## Install on macOS

**[Download the macOS DMG](https://github.com/artyom-gaibovich/reeltext/releases/download/0.3.0-preview.1/ReelText-0.1.0-arm64-local.dmg)** · Apple Silicon, macOS 15 or later

Open the DMG and drag **ReelText** into **Applications**. Eject the image and open ReelText from Finder. This preview uses an ad hoc signature and has no Apple notarization ticket, so Gatekeeper may block it on another Mac. The checksum is available on the [GitHub preview release page](https://github.com/artyom-gaibovich/reeltext/releases/tag/0.3.0-preview.1).

On first launch, choose and install a Whisper model in the app. **Whisper small** is the multilingual default, uses automatic language detection, and requires a one-time 488 MB download. Allow microphone access if you plan to record. Whisper, FFmpeg, ffprobe, yt-dlp with EJS, and Deno are bundled. Users need no development tools or external runtime installations.

## Data and privacy

ReelText stores transcripts, its processing queue, templates, and note snapshots in local SQLite. Provider keys live in macOS Keychain. Local recognition works offline once a model is installed. Network access is needed for model downloads, YouTube retrieval, and the cloud functions you choose. ReelText sends transcript text and prompt instructions only when you explicitly request a cloud note or enable note generation for an intake job. An interrupted provider request requires an explicit retry.

Before replacing the app, quit it and back up `~/Library/Application Support/com.reeltext.desktop/`.

## Built with

| Area | Technologies |
| --- | --- |
| Desktop | [Tauri 2](https://tauri.app/), Rust, macOS Keychain |
| Interface | React 19, TypeScript, Vite, Bun |
| Local processing | [whisper.cpp](https://github.com/ggml-org/whisper.cpp), FFmpeg, yt-dlp, Deno |
| Storage | SQLite, schema v4 |
| Specifications | [OpenSpec](https://openspec.dev/) |

## Development

- [Repository map for agents](AGENTS.md)
- [Desktop development guide and prototype](docs/desktop/README.md)
- [Stage 6 verification results](docs/desktop/stage-6.md)
- [Signed macOS distribution and clean Mac acceptance](docs/desktop/release.md)
- [Completed transcription notes change](openspec/changes/add-transcription-notes/)
- [Browser baseline and pinned upstream evidence](docs/reverse-engineering/progress.md)

Validate the specifications with `openspec validate --all --strict` from the repository root.
