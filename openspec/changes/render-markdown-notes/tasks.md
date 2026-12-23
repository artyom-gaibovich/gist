# Tasks

## 1. Prototype review and approval

- [x] 1.1 Prepare the ten synthetic fixtures below under `docs/prototypes/07-render-markdown-notes/`. Record seed, generator and body lengths. Verify all variants load identical bodies offline with local assets, mocked native actions, delayed results, errors, scenario chooser and reset. No Tauri, personal data or provider account.
- [x] 1.2 Build three working alternatives using real local renderers. Compare a centered column with collapsible outline, persistent side outline and compact popover. Vary typography and code and formula presentation. Exercise both modes, outline, return to top, all copies and failure paths. Document candidate dependencies, licenses, bundle sizes, isolation and browser limitations.
- [x] 1.3 Run the corpus in each variant at 1200 × 800 and 800 × 550. Record a matrix for Midnight, Graphite and Plum with Blue, Lavender, Pink and Amber. Capture labeled normal, boundary, failure and first-screen states before diagrams finish. Check keyboard focus, contrast and access to the right edge and bottom. Include a 20–30 minute lecture review.
- [x] 1.4 Provide the actual entry path, tested launch command or local URL and server start/stop steps if needed. Present screenshots, differences, recommendation, limitations and a click-through checklist. Ask the owner to choose, combine, revise or reject. Record explicit approval, version, adjustments and date in the design. Rework and repeat review if rejected or if source and copy actions are hard to find or long reading is uncomfortable.

**Stop before section 2 until 1.4 has explicit owner approval.** All production work, dependency installation in the app, storage changes and native integration follow that decision. Revisit material deviations with the owner. The owner approved Reader 07 v1 C on 2026-12-23.

## 2. Document and excerpt contracts

- [x] 2.1 Preserve disposable previous-schema fixtures before storage work. Exercise v4 initialization, reopening and rollback, including a library without the notes extension. Capture counts, IDs, ordered segments and text, answers, links, timestamps, custom prompts, defaults, preferences, job states, pending requests and snapshots for comparison in 5.1.
- [x] 2.2 Implement the shared bounded parser and typed detail projection. Test all syntax, code precedence, delimiter and currency rules, unclosed fences, limits and document failure. Verify `note_detail` always returns the original available answer even when Preview fails. Record chosen dependencies, notices and size changes.
- [x] 2.3 Implement readable runs and source mapping. Test a fixture consumer against both modes for `Изучаем **машинное обучение** на примерах.`, repeated headings, Cyrillic cells, emoji, combining marks, CRLF, late `loss.backward()` and `E=mc^2`. Assert exact targets, intact formulas and exclusion of hidden data and UI.
- [x] 2.4 Replace raw prefix handling in `collection.rs` for both paged lists. Extend Rust and `library-pagination.cjs` checks for cut tokens, excerpt bounds, matching cards, missing sources and stale responses. Inspect IPC for unchanged paging, no full body or snapshot and no extra detail requests.

## 3. Reading and isolation

- [x] 3.1 Integrate the approved note reader with typed navigation. Add a repeatable UI harness with documented launch steps. Test default Preview, exact Markdown, metadata separation, source availability, unchanged plain transcripts, menu cancellation, native text selection and recovery from parse failure. Compare stored data before and after.
- [x] 3.2 Implement the outline, session anchors, pinned actions and local overflow regions. Automate 07.4 and 07.8 at both sizes, including repeated headings, keyboard scrolling, return to top, late diagrams, job events, rapid note switches, back navigation and collection focus.
- [x] 3.3 Bundle local fonts, highlighting, math and restricted Mermaid rendering. Exercise valid and invalid neighbors, unknown languages, cancellations, worker failure and every limit in the design just below, at and above the boundary. Verify 07.2 with usable controls and visible source. Record final limits and CSP compatibility.
- [x] 3.4 Implement inert content handling and the narrow browser action. Run shared URL cases in Rust and UI tests for absolute HTTP(S), missing hosts, credentials, malformed URLs, controls, relative links and disallowed schemes. Spy on requests, navigation, launches and IPC during rendering, focus, mode changes, unsafe activation and explicit valid activation. Verify 07.5 and 07.6 including launch failure.

## 4. Clipboard

- [x] 4.1 Implement exact Markdown and per-block copy. Compare clipboard payloads with original body and code slices for 07.1 and 07.3, including tabs, trailing newlines, Markdown and dollar signs. Verify no controls, metadata or fences enter block copy.
- [x] 4.2 Implement plain and safe rich serializers, dual clipboard formats and selectable manual recovery. Test emphasis, lists, tables, code, formula and diagram source, inert markup, denied writes for every format, error announcements and restored focus. Document formatting limitations and any narrowly scoped native fallback.

## 5. Factory prompts

- [x] 5.1 Apply the one-time transactional migration to disposable copies first. Test fresh, older and v4 initialization, exact factory tuples, single-field mismatches, custom defaults, deletions and edits after upgrade. Inject failures mid-update and before commit, recover and reopen twice. Diff against 2.1 and allow only intended body updates and migration bookkeeping. Verify rollback preserves later edits.
- [x] 5.2 Test standalone and combined submissions using local responses. Compare selected instructions and snapshots, including pending and interrupted attempts. Verify no hidden additions, regeneration or provider traffic, speech committed first and explicit retry retained.

## 6. Native evidence and acceptance

- [x] 6.1 Record commands and outcomes for `openspec validate --all --strict`, `(cd apps/desktop && bun install --frozen-lockfile && bun run build)`, `cargo test --locked --lib --manifest-path apps/desktop/src-tauri/Cargo.toml`, the reader harness and pagination regressions. Review ignored tests before running any. Keep live libraries, credentials, media and paid services out of verification.
- [x] 6.2 Follow the desktop build skill with an isolated macOS profile. Rerun the corpus offline in Tauri, including restart, keyboard navigation and a 20–30 minute reading session. Compare labeled native and approved captures side by side at both sizes across the appearance matrix. Record differences and approved deviations separately from browser results.
- [x] 6.3 Observe native network, IPC, launches and webview location for 07.5–07.6 using controlled destinations. Verify actual pastes in Pages and a plain editor, compare exact strings and rich/plain alternatives, and exercise denied writes. Attach observations to the corresponding rows.
- [x] 6.4 Measure warm p95 from open dispatch to first readable long Preview on Apple Silicon against ≤ 500 ms. Record full preview and diagram completion separately, plus cold start, peak memory, failures, macOS, chip, memory, build, warm-up and sample count. Use the shared Small, Medium and Large synthetic libraries and record seed, generator, text lengths and disk size.
- [ ] 6.5 Fill the table with observed results and evidence links. Provide a runnable local build or tested launch steps, manual checklist, observations, limitations and unverified checks. Obtain explicit owner acceptance for that candidate. Keep publication separate.

Stop affected work for data loss, uncontrolled requests, executable note content, UI lockup or a needed isolation change. Missing evidence, failed scenarios, hidden text, window overflow, broken offline use, incorrect copying, prompt regression or a missed timing target block acceptance.

## Corpus for prototype and native review

Open each fixture offline, toggle both modes, follow available outline entries, try every copy format and inspect the first screen and final content. Check keyboard access and focus after dismissing controls.

| Fixture | Required observations |
| --- | --- |
| Programming lecture | Python, Go, Rust, SQL, JSON, shell, unknown language, literal whitespace |
| Mathematics lecture | Variables, matrix, fraction, integral, system, escaped delimiters and currency |
| Architecture notes | Flow and sequence diagrams, invalid diagram between valid paragraphs |
| Meeting summary | Nested lists, tasks, tables, links, emphasis, quotes, rules and strikethrough |
| Long academic lecture | H1–H6, repeated headings, delayed diagrams, outline, top and resume |
| Mixed language | Cyrillic, English, Unicode, emoji and long words |
| Broken Markdown | Unclosed fences, malformed math and unsupported syntax |
| Plain text | Old note, blank lines, missing source and unchanged copy |
| Unsafe content | Inert HTML, event handlers, blocked remote image, unsafe link and diagram interaction |
| Very long lines | Wide table, unbroken code, oversized equation and resource fallback |

## Acceptance traceability

IDs follow the [brief's acceptance table](../../../docs/intents/15-12-2026/07-render-markdown-notes.md#acceptance-scenarios). The [delta](specs/transcription-notes/spec.md) carries the same IDs. Results below refer to product verification. Strict proposal validation alone cannot establish them.

| ID | Requirement | Tasks | Observable check | Result |
| --- | --- | --- | --- | --- |
| 07.1 | Read saved notes in Preview and Markdown | 2.2, 3.1, 4.1, 6.3 | Toggle twice, inspect fences and math, compare Markdown and stored data exactly | [Preview and source toggled, original strings matched](../../../docs/desktop/reader-07/README.md#reproduce) |
| 07.2 | Render supported blocks independently offline | 2.2, 3.3, 6.2 | Break math and Mermaid offline, verify local source and working neighbors and actions | [Two diagrams and a local fallback, offline formulas and code](../../../docs/desktop/reader-07/README.md#native-results) |
| 07.3 | Copy notes and code offline | 4.1, 6.3 | Compare literal indented code including dollars with the pasted block | [TextEdit preserved literal Python and tabs](../../../docs/desktop/reader-07/README.md#clipboard-and-isolation) |
| 07.4 | Navigate a continuous note | 3.2, 6.2 | Reach the last table cell at 800 × 550 without moving the window or losing actions | [Local keyboard scroll and zero window overflow](../../../docs/desktop/reader-07/README.md#native-results) |
| 07.5 | Contain untrusted note content | 3.4, 6.3 | Observe zero content-triggered fetches, launches, executions and privileged calls | [Inert markup, zero observed HTTP loads](../../../docs/desktop/reader-07/README.md#clipboard-and-isolation) |
| 07.6 | Contain untrusted note content | 3.4, 6.3 | Verify exactly one browser launch per explicit valid activation and unchanged webview | [One AppKit call, location unchanged](../../../docs/desktop/reader-07/README.md#clipboard-and-isolation) |
| 07.7 | Upgrade only exact factory prompts | 2.1, 5.1, 5.2 | Upgrade twice, compare all preserved data and exact changed rows | [Reopen, rollback, retry and exact matches passed](../../../docs/desktop/reader-07/README.md#storage) |
| 07.8 | Navigate a continuous note | 3.2, 6.2, 6.4 | Revisit the correct repeated section and offset after diagrams load without paging | [Repeated heading restored, long note completed](../../../docs/desktop/reader-07/README.md#native-results) |
| Text projection | Map readable note text to the document | 2.3, 2.4 | Check both excerpts and exact spans in both modes | [Unicode, code, math and matching page excerpts passed](../../../docs/desktop/reader-07/README.md#implemented-limits) |
| Clipboard recovery | Copy notes and code offline | 4.2, 6.3 | Verify rich and plain recipients and manual recovery | [Pages and TextEdit passed, denial simulated in Chromium](../../../docs/desktop/reader-07/README.md#clipboard-and-isolation) |
| Reading time | Navigate a continuous note | 6.4 | Warm first readable p95 ≤ 500 ms, diagram time separate | [Foreground p95 43 / 42 / 42 ms](../../../docs/desktop/reader-07/README.md#native-results) |
