# Notes by course · Implementation checks

## Integration base

Local HEAD a173484 plus existing output-limit edits, including SQLite v5. This checkout stores the historical label in jobs.name and has no independent title column. The approved layout uses the template and historical label for legacy titles. The reader, projection, excerpt and link handling come from the local origin/main at 39e063c. The upstream prompt migration and release version changes are excluded. Course browsing requires no schema upgrade.

## Disposable data

[Generator](../../../apps/desktop/tests/pagination-fixture.py) uses a fixed UTC epoch of 1797076800 and sequential IDs. Run `python3 apps/desktop/tests/pagination-fixture.py small /tmp/new-name.sqlite` with a fresh path. Two runs per size on Python 3.13 with SQLite 3.45.3 produced byte-identical pairs. R0039 and R0040 share Лекция 1. N00001 retains Midterm review separately from its live lecture. N00002 captures Study guide. N00022 retains HIST110, N00023 has no course despite its title. The nineteenth result shares its ID with its record. The unfinished pending request is excluded from all counts. Walkthrough keeps the original job count for pagination tests.

| Set | Transcripts | Completed notes | Live codes | Disk bytes | Speech bytes | Note bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Small | 50 | 100 | 50 | 1175552 | 455880 | 451124 |
| Medium | 500 | 1000 | 120 | 12689408 | 5658560 | 4497624 |
| Large | 5000 | 10000 | 120 | 126849024 | 56707280 | 44962624 |
| Walkthrough | 1248 | 480 | 120 | 20697088 | 14141080 | 2157492 |

The longest transcript contains 159360 bytes and spans three hours. The longest note contains 16613 bytes. Independent titles use a separate disposable rename-contract fixture.

## Offline review of the built user interface

From the repository root, open the generated file with `open apps/desktop/src-tauri/target/notes-course-preview.html`. This file is a local build artifact. To regenerate it, run the following commands.

```sh
cd apps/desktop
bun install --frozen-lockfile
bun run build
node tests/notes-by-course.cjs
open src-tauri/target/notes-course-preview.html
```

The preview loads the compiled React application with the [09-v1 library](../../../docs/prototypes/09-notes-by-course/fixtures.js), simulated IPC and a simulated provider. It starts with 50 transcripts and 52 notes. Reload to reset the in-memory library. Course shortcuts and page sizes can persist as browser preferences. Settings, recording, native services, external links and diagram rendering are outside this preview. Do not enter credentials.

1. Compare Graph search quiz and Traversal study guide. Both show the same CS101 source and different templates. Tab to a title to see the excerpt. Open it to check the provider and model.
2. Select CS101 and MATH204 in Course, choose Oldest first and check 34 matches. Open a row on page two and go back. Check focus, scroll and the range 11–20 for ten rows per page.
3. In New note, choose T001, then deselect CS101 while keeping MATH204. Check that Create note is disabled. Cancel and verify the original view.
4. Choose ART105. Check that the library explains the empty course. Open New note and check eight ART105 lectures. T008 is unavailable. Choose T004, submit once and return to Notes from Processing. Expect one result in ART105.
5. Filter to CS101, start New note and search for Лекция 1. Check T039. With All courses, T040 from MATH204 also appears.
6. Reload and clear filters. Open Trade routes and HIST110 archive visit offline. Only Trade routes should match HIST110. Both have unavailable sources.
7. For delayed replies and Retry, run the [automated browser check](../../../apps/desktop/tests/notes-by-course.cjs). It injects failures and switches courses during outstanding requests.

[Paired captures](evidence/compare.html) compare the approved B v1 and the application at 800 × 550 and 1200 × 800. Each pair shows the same state and size. The application omits prototype controls, shows the real navigation and Processing count, and includes provider settings, the request warning and output limit. The resulting vertical space differs. The source remains under the title, the template has a separate column and the source list stays visible beside the prompt.

## Verification log · 2026-12-23

From the repository root, the following commands were run.

```sh
openspec validate --all --strict
(cd apps/desktop && bun install --frozen-lockfile && bun run build)
cargo test --locked --lib --manifest-path apps/desktop/src-tauri/Cargo.toml
cargo test --locked --lib --manifest-path apps/desktop/src-tauri/Cargo.toml -- \
  --skip mock_catalog_errors_and_timeout --skip corrected_key_reuses_checkpoint
for size in small medium large; do
  GIST_COURSE_FIXTURE=$size cargo test --locked --lib \
    --manifest-path apps/desktop/src-tauri/Cargo.toml browsing_and_cancel -- --nocapture
done
(cd apps/desktop && GIST_SINGLE_PROCESS=1 GIST_SCREENSHOTS=/private/tmp/09-screen node tests/library-pagination.cjs)
```

- OpenSpec passed 8/8. Frozen install and TypeScript/Vite build passed with Bun 1.4.5 and Vite 8.4.2.
- Rust passed 29 tests. Two tests failed when the sandbox denied binding a mock listener on 127.0.0.1. The affected tests were `cloud::tests::mock_catalog_errors_and_timeout` and `notes::tests::corrected_key_reuses_checkpoint`. The second command passed 29 with these two filtered. Five ignored tests remained unverified. No real credentials or paid services were used.
- [SQLite checks](../../../apps/desktop/src-tauri/src/collection.rs) exercised two traversals per direction, tied timestamps, resizing by typed anchor, concurrent commit, legacy and independent titles, retained and unknown courses, and duplicate source names. [Generation checks](../../../apps/desktop/src-tauri/src/notes.rs) covered source validation before enqueue, speech, snapshots, combined intake and interrupted generation.
- All three disposable fixtures remained byte-identical after each of three offline database reopens with course browsing, detail, source search and lookup. This comparison covers all tables and stored fields. The separate UI check observed zero submissions on cancellation. These were database reopens and browser cancellation with simulated IPC. A complete native restart is pending.
- [Browser harness](../../../apps/desktop/tests/library-pagination.cjs) used local Playwright via `GIST_PLAYWRIGHT_PATH` pointing to the installed Playwright module. Chromium headless shell 159.0.8154.6 ran offline in single-process mode with GPU disabled. Requests to gist.test were fulfilled directly from dist. The desktop pagination suite and [seven scenarios](tasks.md#acceptance-trace) passed at both sizes using mock commands.

### Page read measurements

Apple M3 Pro, 18 GB, macOS 27.2.1, Rust test build. For each of three opens, discard one warm-up and measure five reads each at first, middle and last page. Nearest-rank p95 of 45 warm reads per size for ten unfiltered notes including excerpts was 4.20 ms on Small, 6.44 ms on Medium and 34.78 ms on Large. Large previously took 363.39 ms at p95. Unfiltered reads now defer course joins until they fetch visible summaries and reuse the total. These figures exclude IPC and rendering. Filtered end-to-end page timings, cold startup, peak memory, search response, first readable long Markdown content (target ≤ 500 ms) and full native preview remain unmeasured.

### Native candidate and remaining evidence

From apps/desktop, with the local helpers described in the [build guide](../../../.agents/skills/desktop-build/SKILL.md), the review build used a separate identifier and an isolated temporary home.

```sh
profile=$(mktemp -d)
bun run tauri build --debug --bundles app --config '{"identifier":"com.reeltext.notes-course-review","productName":"Gist Course Review"}'
app="src-tauri/target/debug/bundle/macos/Gist Course Review.app"
codesign --force --sign - --entitlements src-tauri/Entitlements.plist "$app"
codesign --verify --strict --deep "$app"
lipo -archs "$app/Contents/MacOS/gist"
HOME="$profile" python3 verify-bundle.py "$app"
HOME="$profile" CFFIXED_USER_HOME="$profile" "$app/Contents/MacOS/gist"
```

Here `profile` was an empty disposable directory created with `mktemp -d` for this review. The arm64 debug bundle built and passed ad hoc signature verification. Whisper, ffmpeg, ffprobe and deno passed the bundle check. The bundled yt-dlp failed to initialize its semaphore with `semctl: Operation not permitted`. Launch stopped with SIGABRT in Apple's `_RegisterApplication` during `NSApplication init` before queue initialization. The final crash report was gist-2026-12-23-215916.ips. Computer Use did not have approval to control Gist Course Review.

The seven native scenarios, WebKit and keyboard behavior, restored page sizes, restart, native captures and timings remain open. Rerun on a macOS desktop with window access, an isolated profile, synthetic data and a simulated provider. Repeat the two loopback tests where local listeners are available. Review the [seven rows](tasks.md#acceptance-trace) before recording final owner acceptance. Prototype approval covers layout only. No release was published.

| Local artifact | SHA-256 |
| --- | --- |
| Offline HTML, first note and reload tested in Chromium | `dd91f8e24c228875ee66f3db27ea05be5da6bb52150ce97b663aa2229e5bc834` |
| Signed debug executable inside Gist Course Review.app | `48613364d8ea01704c47c7ba66f1b5445e98fb235e96934157fb0cf6885f42a0` |

## Release integration · 2026-12-23

Gist 0.5.0 integrates the course changes on the published Gist 0.4.1 commit `39e063ce06cb06556ffa910f540523fed8f2fd1f`, retaining the upstream prompt migration and its tests. The release worktree passed strict OpenSpec validation (8 items), the frozen frontend install and build, and the course/pagination browser checks at both window sizes. The first debug Rust runs passed 34 regular tests, including both loopback tests, and failed the existing Markdown byte-budget test on the 250 ms parser deadline. Five external-service tests remained ignored. The Markdown reader harness was updated to use the table's row action and current source fields. Its first run encountered a formula rendering fallback under load. Native review remains separate from the simulated browser evidence.

The optimized Rust suite passed all 35 regular tests and left 5 ignored. The external-size fixture initially detected the inherited one-time Markdown prompt migration; its byte-for-byte comparison now starts after that migration. The existing upgrade tests independently cover preservation and rollback during migration.
