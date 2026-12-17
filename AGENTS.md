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

## Specifications and invariants

- [OpenSpec baseline](openspec/specs/) defines desktop workspace, processing and notes, plus the inherited transcription and YouTube contracts.
- [Prototype](docs/desktop/ReelText-prototype.html) defines variant C with intake above the library. Keep model installation and selection in the UI and multilingual small with auto language detection as the default.
- Keep provider secrets in Keychain. Send transcript and prompt only for explicit cloud-note requests. Commit speech before generation, preserve past note snapshots, and require explicit retry for an interrupted provider request.
- Write documentation, code comments and app copy in English. Keep original-language test inputs and protocol literals where behavior depends on them.

## Build and verify

- From the root, run `openspec validate --all --strict`.
- From `apps/desktop`, run `bun install --frozen-lockfile` and `bun run build`. Follow the [local development guide](README.md#local-development) to prepare helpers for `bun run tauri dev` on macOS.
- From the root, run `cargo test --locked --lib --manifest-path apps/desktop/src-tauri/Cargo.toml`. Some regular tests need loopback. Review the ignored tests before running them because they can use Keychain, YouTube, or a billable cloud provider.
- Use the [desktop build skill](.agents/skills/desktop-build/SKILL.md) for Tauri development and local packaging. Use Conventional Commits as described in the [commit skill](.agents/skills/git-commit/SKILL.md).

## Releasing

- For an authorized publication, follow the [Gist macOS release workflow](.agents/skills/desktop-build/SKILL.md#publish-a-macos-release) through GitHub asset verification. A Git push publishes source. Shipping the desktop app also requires publishing the freshly built DMG, its checksum, and the matching third-party materials on GitHub Releases.
- After a desktop code or UI change, build the release DMG from the exact commit being tagged. Confirm that the download link resolves to that release and that the downloaded image matches the locally verified checksum.

## Task delivery

For A2A requests use the [a2a skill](.agents/skills/a2a/SKILL.md). Start in the current project. Use the brief or short request supplied by the owner. The [Russian guide](tools/a2a-pilot/README.ru.md) includes the short commands.

For a request to commit, push a topic branch, open a PR or ship a build, use the [delivery instructions](tools/a2a-pilot/README.md#delivery). Carry the requested endpoint through the task without asking for individual Git or build commands. Start the task in its own worktree. Keep planning-only requests read-only. Report the exact commit, remote verification, artifact path and any remaining blockers. Owner acceptance applies to a specific candidate. Only publish when the owner authorizes publication.
