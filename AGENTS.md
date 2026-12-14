# Gist project map

Gist is an Apple Silicon macOS app built with Tauri 2, Rust, React and TypeScript. It transcribes local media, microphone recordings and YouTube videos with Whisper. Users can opt into cloud-generated notes.

## Where to work

| Area | Entry points |
| --- | --- |
| Workspace | [App.tsx](apps/desktop/src/App.tsx) owns navigation, intake and the library. [Picker.tsx](apps/desktop/src/Picker.tsx) is the shared selector. [Processing.tsx](apps/desktop/src/Processing.tsx) shows progress and recovery. |
| Models and media | [ModelSetup.tsx](apps/desktop/src/ModelSetup.tsx) selects and installs models. [model.rs](apps/desktop/src-tauri/src/model.rs) verifies downloads. [media.rs](apps/desktop/src-tauri/src/media.rs), [microphone.rs](apps/desktop/src-tauri/src/microphone.rs) with [microphone.m](apps/desktop/src-tauri/src/microphone.m), and [youtube.rs](apps/desktop/src-tauri/src/youtube.rs) handle intake and helpers. |
| Persistence | [store.rs](apps/desktop/src-tauri/src/store.rs) owns SQLite v4 and migrations. [queue.rs](apps/desktop/src-tauri/src/queue.rs) drives persistent processing. |
| Cloud and notes | [providers.rs](apps/desktop/src-tauri/src/providers.rs) owns profiles and Keychain. [cloud.rs](apps/desktop/src-tauri/src/cloud.rs) handles external requests. [prompts.rs](apps/desktop/src-tauri/src/prompts.rs) and [notes.rs](apps/desktop/src-tauri/src/notes.rs) own templates, note snapshots and generation. |
| Native boundary | React invokes Rust commands registered in [lib.rs](apps/desktop/src-tauri/src/lib.rs). [tauri.conf.json](apps/desktop/src-tauri/tauri.conf.json) defines the window, IPC policy and bundle. Vite serves the development UI on port 1420. |
| Browser baseline | [apps/browser](apps/browser/) contains the T05 patch and check. [Pinned revisions](docs/reverse-engineering/progress.md) and [API contracts](docs/reverse-engineering/api-contract-matrix.md) describe the separate browser and server repos. |

## Specifications and invariants

- [OpenSpec baseline](openspec/specs/) covers transcriptions and YouTube audio and video. [add-transcription-notes](openspec/changes/archive/2026-12-14-add-transcription-notes/) records the completed workspace, processing, notes and T05 changes in its design, specs and task list.
- [Prototype](docs/desktop/ReelText-prototype.html) defines variant C with intake above the library. Keep model installation and selection in the UI and multilingual small with auto language detection as the default.
- Keep provider secrets in Keychain. Send transcript and prompt only for explicit cloud-note requests. Commit speech before generation, preserve past note snapshots, and require explicit retry for an interrupted provider request.
- [Stage 6](docs/desktop/stage-6.md) distinguishes native Mac checks, browser simulations and outstanding release verification.

## Build and verify

- From the root, run `openspec validate --all --strict`.
- From `apps/desktop`, run `bun install --frozen-lockfile` and `bun run build`. Follow the [desktop guide](docs/desktop/README.md) to prepare helpers for `bun run tauri dev` on macOS.
- From the root, run `cargo test --locked --lib --manifest-path apps/desktop/src-tauri/Cargo.toml`. Some regular tests need loopback. Review the ignored tests before running them because they can use Keychain, YouTube, or a billable cloud provider.
- Use the [desktop build skill](.agents/skills/desktop-build/SKILL.md) for Tauri development and local packaging. Follow the [release guide](docs/desktop/release.md) for preview assets, licensing and installation checks. Use Conventional Commits as described in the [commit skill](.agents/skills/git-commit/SKILL.md).
