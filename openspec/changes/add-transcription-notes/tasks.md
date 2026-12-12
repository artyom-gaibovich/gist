# Tasks

## 1. Mac development environment

- [x] 1.1 Follow docs/desktop/README.md to prepare the toolchain. Verify the Rust target, Bun and media executables and record tested versions.
- [x] 1.2 Build whisper.cpp and run the short Russian fixture twice, once offline. Check that the JSON contains ordered, nonempty speech with timestamps.
- [x] 1.3 Scaffold the Tauri 2 and React TypeScript app in apps/desktop, commit lockfiles and confirm the dev window opens on Mac.

## 2. First local transcript

- [ ] 2.1 Create versioned SQLite storage for records, segments and jobs. Test migrations, reopen and atomic transcript completion on a temporary database.
- [ ] 2.2 Implement model setup with verified downloads. Test missing, corrupt and ready states and verify a failed replacement retains the previous model.
- [ ] 2.3 Implement local file selection, format and size validation, course and tags, FFmpeg conversion and local recognition. Verify a Russian file reaches the library offline and empty speech produces an actionable error.
- [ ] 2.4 Display full text and copy it only after a successful clipboard write. Test order, empty and malformed records, permission denial and manual selection on the Mac.
- [ ] 2.5 Document the first-run model installation and verify the saved transcript survives an app restart.
- [ ] 2.6 For the existing browser detail surface, locate the pinned client from docs/reverse-engineering/progress.md and implement T05 with its current record API. Verify textOnly and raw shapes, prompt preparation and clipboard failure in that client.

## 3. Workspace and input sources

- [ ] 3.1 Build the inline desktop form and shared selectors against docs/desktop/ReelText-prototype.html. Test keyboard operation, source switching, recent courses, 120 codes, multiple filters and opening and closing the form.
- [ ] 3.2 Implement appearance settings with dark presets and accents. Verify focus, selection, error labels and restoration across restart.
- [ ] 3.3 Add microphone access, capture and stop with local recognition. Verify denial, empty tags, device release and offline recognition on a physical Mac.
- [ ] 3.4 Add single-video retrieval with yt-dlp and media conversion. Verify retrieval failure, cleanup, a successful transcript and independent access to the audio and video download tools.
- [ ] 3.5 Add one persistent job per input with bounded recognition concurrency. Test a mixed batch, navigation, missing input and crash recovery without overwriting earlier results.

## 4. Cloud providers and prompts

- [ ] 4.1 Add provider profiles, per-provider model selection and macOS Keychain access. Test key replacement, removal, switching, restart and redaction from logs and storage.
- [ ] 4.2 Implement two cloud adapters and a connection check with no transcript. Test mock requests for destination, payload boundaries, authentication failures, rate limits, timeouts, empty responses and context overflow.
- [ ] 4.3 Implement prompt management and a default summary template. Test persistence, blank values, default replacement and one-time overrides. Document which data leaves the Mac and how to change the destination.

## 5. Notes and recovery

- [ ] 5.1 Build the note composer from Notes and transcript detail. Test source search, selection, optional instruction and blocking an unusable source or missing credentials.
- [ ] 5.2 Save notes and their input snapshots. Verify multiple results, later template edits, offline reading and copying, linked navigation and deleted-source behavior.
- [ ] 5.3 Add opt-in generation to each intake route. Assert that an unchecked request sends no cloud traffic and that a combined request starts only after usable speech is committed.
- [ ] 5.4 Display progress and failure actions. Test a rejected key followed by a corrected retry, two concurrent retry clicks, stale completions and interruption after submission. Verify one result per job and no repeated recognition.
- [ ] 5.5 Document recovery for provider errors and interrupted jobs. Verify the instructions by recovering a failed generation with the original media removed.

## 6. Integrated Mac verification

- [ ] 6.1 Bundle and sign the helpers for the supported Mac target. Verify runtime dependencies and launch the app from Finder without development tools in PATH.
- [ ] 6.2 On a clean profile exercise file, microphone and video intake, including offline local recognition and a selected cloud provider with a non-sensitive test fixture. Verify saved notes and transcripts after restart.
- [ ] 6.3 Run strict OpenSpec validation and compare the implemented flows against each scenario. Record the verified platforms and outstanding limitations before archive.
