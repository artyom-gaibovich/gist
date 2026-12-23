# Gist 0.4.0 · Reader 07

The owner selected [C](../../prototypes/07-render-markdown-notes/README.md) on 23 December 2026. Production retains the desktop rail, Back and the source shortcut. Note details hold metadata and the previous prompt separately from the compact reading column. The controls remain in view. The prototype's scenario controls are absent.

| Viewport | Approved reference | Native WKWebView |
| --- | --- | --- |
| 1200 × 800 | ![Reference](../../prototypes/07-render-markdown-notes/screenshots/C-1200x800-normal.png) | ![Desktop](full-0.png) |
| 800 × 550 | ![Reference](../../prototypes/07-render-markdown-notes/screenshots/C-800x550-normal.png) | ![Desktop](resize-0.png) |

See [diagrams and fallback](full-2.png), [wide content](resize-9.png), [end of lecture](reading-120.png) and the [appearance matrix](appearance.md). These captures and measurements preceded the final code font, scheduling, menu and clipboard refinements. They are evidence from isolated builds. No owner acceptance of the final binary is implied.

## Reproduce

From the repository root with the [local toolchain](../../../README.md#local-development) and a Playwright Chromium installation, run

```sh
openspec validate --all --strict
(cd docs/prototypes/07-render-markdown-notes && bun install --frozen-lockfile --ignore-scripts)
export GIST_PLAYWRIGHT_PATH="$PWD/docs/prototypes/07-render-markdown-notes/node_modules/playwright"
(cd apps/desktop && bun install --frozen-lockfile && YT_DLP="$HOME/.local/bin/yt-dlp" python3 prepare-helpers.py && bun run build && bun tests/renderer.js)
cargo test --locked --lib --manifest-path apps/desktop/src-tauri/Cargo.toml
node apps/desktop/tests/reader.cjs
node apps/desktop/tests/library-pagination.cjs
```

Seven OpenSpec validations, locked Bun build, worker tests, 30 regular Rust tests and both browser suites passed. Five opt-in tests were excluded after review. No personal recordings, real libraries, credentials or paid requests were used. The offline Chromium harness runs the built frontend against Rust projections from the ten synthetic bodies plus a failed projection, at both sizes. IPC, clipboard denial and launch failure are simulated there. The separate [prototype matrix](../../prototypes/07-render-markdown-notes/matrix.csv) covers 720 combinations.

## Implemented limits

Rust uses pulldown-cmark 0.13.6 (MIT) with unicase 2.10.0 (MIT or Apache-2.0). Answer limits are 2 MiB, 32 levels, 20,000 nodes, a structural density check and 250 ms cooperative time checks. The time limit cannot interrupt an individual parser call. A failed projection leaves the body intact. Lists read 8,193 scalars for a bounded 8,192-scalar prefix and show up to 110 readable characters plus an ellipsis. UTF-8 byte ranges map to JS string offsets. The location harness checks repeated sections, styled text, Unicode, formula and code spans.

Two disposable local workers handle highlight.js 11.13.0 (BSD-3-Clause, 64 KiB), KaTeX 0.19.1 (MIT, 8 KiB, 500 expansions) and restricted Mermaid syntax (16 KiB, 100 participants, 200 messages). Deadlines are 200 ms for code and math and one second for diagrams. htmlparser2 12.0.0 (MIT) parses renderer output into allowlisted elements. Only linear flowchart LR edges and simple sequenceDiagram messages are supported. Other forms stay readable as source. Math uses native MathML. JetBrains Mono Latin 400 ships locally via Fontsource 5.3.1 (OFL-1.1). No CSP changes or remote fonts. The Vite build grew from 287.14 to 299.15 kB main JS and 14.35 to 19.51 kB CSS, plus a 357.41 kB worker and 21.16 kB font.

## Native results

Apple M3 Pro, 18 GiB, macOS 27.2.1, arm64 release build with embedded assets, separate application ID and disposable SQLite profiles. The temporary measurement build logged timings and captured WKWebView snapshots. A second debug build with the final UI used loopback destinations and logged browser invocations. These hooks are excluded from the app. No provider, model or external server was required. The scripts toggled both modes across all ten fixtures and both sizes after restart. The 12 theme/accent pairs at both sizes used the programming fixture. The [20-minute automated scroll](reading.txt) reached the final sentence without page overflow. This measures layout continuity, not subjective reading comfort.

[Samples](native.csv) use the long academic lecture, fixture 4 indexed from zero. Each fresh launch included a 300 ms harness delay before opening Notes. Timings below are milliseconds from dispatch, including two animation frames after text appeared. Layout waits for non-diagram jobs. Full waits for all four diagrams. Three warm-ups precede 20 measured opens per library, with nearest-rank p95. RSS from /usr/bin/time -l covers the app process only. The large run includes capture and scroll work.

| Library | Records / notes | Note / segment characters | DB bytes | Ready / first cold open | Warm p95 first / layout / full | Peak RSS bytes |
| --- | --- | --- | --- | --- | --- | --- |
| Small | 50 / 100 | 332510 / 729500 | 1449984 | 432 / 54 | 43 / 43 / 50 | 108085248 |
| Medium | 500 / 1000 | 3325100 / 7295000 | 14278656 | 428 / 42 | 42 / 47 / 47 | 113000448 |
| Large | 5000 / 10000 | 33251000 / 72950000 | 143765504 | 748 / 60 | 42 / 42 / 45 | 396689408 |

The [generator](seed.py) cycles through [fixture bodies](../../prototypes/07-render-markdown-notes/fixtures.js) with seed 71223 and 100 segments per record. Earlier background runs had first p95 of 39, 37 and 22,827 ms and a maximum of 41,215 ms while waiting on animation frames. The repeat recorded visibility and DOM timing separately with the window in front. All foreground first p95 values met the 500 ms target. Background frame timing remains unreliable.

## Clipboard and isolation

In a temporary Pages document the first plain-first write lost styling. Offering HTML first restored a bold 24 pt heading, strikethrough, nested list and a real 3 × 3 table. Pages can renumber pasted lists (the first item appeared as 3). Plain TextEdit received tab-separated cells and readable task markers from that same write. Separate Markdown and Python pastes retained delimiters, indentation, blank lines, literal dollar signs and asterisks. Browser tests compare strings exactly including terminal line breaks. Native checks inspected the editor contents, without reading the system pasteboard. Recovery for each denied format was exercised in Chromium. No native pasteboard command was added.

The unsafe fixture displayed script and image tags as text and the interactive diagram as source. Resource timing showed zero HTTP(S) loads and the webview stayed at tauri://localhost/. One explicit activation of the protocol link produced exactly one recorded AppKit call to http://127.0.0.1:17007/review.html and left the note open. Chromium monitors requests, navigation, popups and IPC. Rust and JS consume the same URL examples. Native resource timing does not constitute a packet capture. The native keyboard check used Down and Escape in Outline and returned focus to its button.

## Storage

The frozen [v4 fixture](../../../apps/desktop/src-tauri/src/fixtures/v4.sql) has three jobs, a transcript with two ordered segments, two notes, three original templates and a custom default. The [upgrade suite](../../../apps/desktop/src-tauri/src/upgrade_tests.rs) compares ordered rows before and after reopening twice, with and without the notes extension. Only exact factory bodies and migration bookkeeping changed. Injected update and marker failures rolled back. Local generation tests checked selected instructions, snapshots, speech-first ordering and explicit retry.

## Owner walkthrough

1. Open a saved lecture in Notes. Toggle Markdown twice and inspect Note details. Check the original transcript separately.
2. Open Outline, choose a repeated heading, return to Notes and reopen. Try Top and Escape. At minimum width scroll to the final table cell.
3. Copy an indented listing and the complete Markdown into a plain editor. Paste formatted text into Pages. Check formulas and diagram source.
4. Review the [acceptance rows](../../../openspec/changes/render-markdown-notes/tasks.md#acceptance-traceability) against the candidate DMG. For a development launch after setup, run `cd apps/desktop && bun run tauri dev` in a disposable macOS account.
