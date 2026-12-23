# Tasks

## 1. Prototype review

**Prototype B v1 approved on 2026-12-23.** The owner selected the source under the note title without further adjustments. This decision permits implementation. Final acceptance is separate.

- [x] 1.1 Prepare a resettable local entry page under `docs/prototypes/09-notes-by-course/` with variant and scenario controls, local assets and mocked commands. Document and test the exact launch path offline without Tauri, personal data or accounts. Record the shared seed, expected IDs and counts for 09.1–09.7.
- [x] 1.2 Build two interactive alternatives on those fixtures. Compare a separate Source transcript column with source under title and extra template space. In each, exercise duplicate names, long titles, sibling notes, the filtered composer, a first note, unavailable sources, slow replies, errors, Retry and cancel.
- [x] 1.3 Compare each alternative beside Transcripts at 1200 × 800 and 800 × 550. Deliver labeled normal, boundary and failure captures and a matrix for Midnight, Graphite, Plum × Blue, Lavender, Pink, Amber. Check keyboard focus, overflow, the pager and toolbar operation with the sidebar absent in the mock.
- [x] 1.4 Present links, launch instructions, differences, recommendation, limitations and a checklist to find a lecture, distinguish sibling notes and create another course's first note. Ask the owner to choose, combine, revise or reject. Redesign if source and note are confused or the course must be reselected. **Stop until explicit approval.** Record the candidate version, adjustments and date in this change. Return material deviations for review.

### Candidate for review · 2026-12-23

[Prototype v1](../../../docs/prototypes/09-notes-by-course/index.html) compares A (source column) and B (source under title). Both use the same visible, paged source list. [Review steps, fixture IDs and browser results](../../../docs/prototypes/09-notes-by-course/README.md) and [side-by-side captures](../../../docs/prototypes/09-notes-by-course/compare.html) cover the browser mock only. The narrow-window scroll correction is included. The approved layout is B, including its filtered composer. The acceptance trace below remains open for production verification.

## 2. Local queries and identity

- [x] 2.1 Record the integration revision, actual schema, title/source fields and Markdown reader availability. Extend disposable pagination fixtures with the [shared library sizes and text volumes](../../../docs/intents/15-12-2026/README.md#test-fixtures-and-performance-targets), 120 codes on larger sets, Unicode, duplicate names and timestamps, old and custom titles, orphan notes, unfinished jobs and shared IDs. Save the generator, seed, sizes and expected records. Verify repeatability without opening the live library.
- [x] 2.2 Resolve source labels, note titles and course once for page and detail reads. Add Notes course options to the workspace summary. Test live, retained and unknown courses, courses with lectures only, independent titles and both job types in Rust/SQLite (09.2, 09.6). Verify exact All courses membership and unchanged transcript options and active counts.
- [x] 2.3 Extend Notes scope, ordering and bound queries for exact membership, count, rank and page. Traverse every page twice in both directions with tied timestamps, resize by typed anchor and overlap a write. Assert coherent ranges, expected IDs and totals, bounded summaries, unchanged linked pages and bare-scope defaults (09.1).
- [x] 2.4 Intersect source term and courses before paging. Revalidate allowed courses, transcript ID and usable speech in the enqueue transaction. Test duplicate titles beyond page one, empty terms, code matches, source loss and excluded IDs. Verify invalid attempts insert nothing and never wake generation (09.3, 09.4, 09.7).

## 3. Notes workspace

- [x] 3.1 Implement the approved main table and persistent controls with the existing picker and pager. Extend `apps/desktop/tests/library-pagination.cjs` to check keyboard access, title versus source, template, readable excerpts, provider/model in detail, independent compact linked notes and sizes at both windows (09.1, 09.5).
- [x] 3.2 Separate Notes and Transcripts state, synchronize sidebar and toolbar and preserve intake through navigation. Test single, multiple and All courses, an older code, no notes globally and no matches in one course. Verify New note stays visible, draft and transcript view survive and no provider call occurs (09.1, 09.2).
- [x] 3.3 Restore typed focus, scroll, order and page on return. Simulate stale success and failure, background refresh and current failure followed by keyboard Retry. Assert consistent controls and totals, stable reader position, reset on scope changes and page-two restoration with the integrated Markdown reader (09.5, 09.7).

## 4. Composer and processing

- [x] 4.1 Copy the Notes courses into the composer and support local changes and clearing with paged term search. Resolve direct transcript routes by ID. Test matching, zero results, source Retry, valid off-page selection, pre-submit course visibility and cancellation back to the original view and trigger (09.2–09.4).
- [x] 4.2 Invalidate excluded selections and guard pending checks and submissions. Race course changes against delayed picker pages, errors and ID lookups. Attempt keyboard submission after exclusion and verify disabled submission, no stale choices, no jobs, no provider calls and unchanged stored data (09.4, 09.7).
- [x] 4.3 Exercise explicit creation from Notes and transcript detail with a simulated provider. Verify one correct ID, speech and snapshot per request, no search/filter payload, Processing navigation and refreshed course membership. Test combined intake separately for speech-first commit, failure preservation and explicit retry after interruption (09.3, 09.6).

## 5. Integration and acceptance

- [x] 5.1 Run `openspec validate --all --strict`, `(cd apps/desktop && bun install --frozen-lockfile && bun run build)`, `cargo test --locked --lib --manifest-path apps/desktop/src-tauri/Cargo.toml` and the repeatable UI harness. Record commands, outcomes, errors and skips. Use only simulated providers and no real credentials.
- [ ] 5.2 Follow the [desktop build guide](../../../.agents/skills/desktop-build/SKILL.md) with an isolated macOS profile. Replay all seven rows in native Tauri. Compare labeled captures with the approved prototype on identical fixtures and sizes. Record keyboard, offline restart, restored sizes, first readable long Markdown content (warm p95 target ≤ 500 ms), full preview and page timings with the shared machine and sampling details. Report misses and deviations.
- [x] 5.3 Compare disposable libraries before and after filtering, cancellation and repeated offline reopen. Check counts, IDs, titles, links, ordered segments and text, note bodies, timestamps, defaults, custom prompts, job states and snapshots. Stop on any content mutation or provider call from filtering. If storage changes become necessary, resolve the design first and verify previous-schema upgrade and injected failure recovery on copies before proceeding.
- [ ] 5.4 Update the evidence table below with actual results and links. Deliver tested launch steps or a runnable candidate, a manual checklist, observations, risks and unverified cases. Reject any course leak, missing valid All courses note or submittable stale source. Missing evidence or failed scenarios block acceptance. Record explicit owner acceptance for the exact candidate separately from prototype approval. No release publication.

## Acceptance trace

IDs follow the [brief's seven rows](../../../docs/intents/15-12-2026/09-notes-by-course.md#acceptance-scenarios) in order. Requirement names match the [workspace](specs/desktop-workspace/spec.md) and [notes](specs/transcription-notes/spec.md) deltas. Groups 1 and 5 apply to every row. [Checks and limitations](verification.md) and [paired browser captures](evidence/compare.html) cover the Rust and mocked UI results. Native replay is outstanding for every row. Results below refer to behavior, separate from specification validation.

| ID | Requirement | Tasks | Observable check | Result |
| --- | --- | --- | --- | --- |
| 09.1 | Page and resume course results | 2.3, 3.1, 3.2 | Select A+B from later pages, oldest first. Compare page one, total and full traversal to the ordered A+B IDs. Exclude C. | Rust traversals passed both ways. UI showed 34 matches and N002 first with Oldest first. |
| 09.2 | Filter Notes independently by course • Keep composer course choices local | 2.2, 3.2, 4.1 | Select a lecture-only course in the sidebar. Stay in Notes, explain zero notes and offer only its lectures without reselection. | UI passed. ART105 offered eight sources. BIO210 intake and instructions survived. |
| 09.3 | Generate a note from a transcript | 2.4, 4.1, 4.3 | Search duplicate titles. Check the job's source ID, the speech received by the simulated provider and the completed note's course. | Rust and UI passed. One simulated submission used T039, CS101 rose to 19 and MATH204 stayed at 16. |
| 09.4 | Keep composer course choices local | 2.4, 4.1, 4.2 | Switch away from the selected source's course. Check immediate clearing, disabled submission, zero jobs and exact return on cancel. | Rust and UI passed. T001 cleared immediately, no request, page two and focus restored. |
| 09.5 | Page and resume course results | 3.1, 3.3 | Open Markdown on page two and return. Compare filters, order, range, scroll and focused note ID. | UI passed. N029 regained focus at the original scroll offset with range 11–20 of 34. |
| 09.6 | Attribute completed notes to their source course | 2.2, 4.3, 5.3 | Clear filters offline. Read known and unknown orphan bodies, check unavailable links and compare historical values. | Rust and UI passed. Both N000 and N099 opened offline. Only N000 matched HIST110. |
| 09.7 | Page and resume course results • Keep composer course choices local | 2.4, 3.3, 4.2 | Finish A after B with success and error. Verify only B's controls, counts, rows and eligible sources remain. | UI passed late success, late failure, source invalidation and keyboard Retry. Rust rejected invalid submissions. |
