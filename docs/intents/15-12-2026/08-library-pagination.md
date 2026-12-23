# 08 · Library pagination

## Problem and outcome

In [App.tsx](../../../apps/desktop/src/App.tsx), `refresh` fetches jobs, records and complete notes. The library slices an in-memory array and `Show more` adds 50 rows. [NoteList](../../../apps/desktop/src/Notes.tsx) and [Processing](../../../apps/desktop/src/Processing.tsx) render entire collections. Reaching navigation gets harder as a library grows. A user should always see where they are, jump to a known range and return from reading without finding their place again.

This is the recommended first change. It owns collection layout, bounded retrieval and navigation. [Search](01-search-transcripts.md) and [Trash](03-delete-notes.md) consume these rules when introduced. Keep continuous document reading, model selection, course pickers and intake behavior intact.

## Product and UX decisions

| Collection | Default | Available sizes |
| --- | ---: | --- |
| Transcripts | 25 | 10, 25, 50, 100 |
| Notes | 10 | 10, 25, 50, 100 |
| Processing | 25 | 10, 25, 50, 100 |
| Trash | 25 | 10, 25, 50, 100 |
| Notes linked to one transcript | 5 | 5, 10, 25 |

- Search inherits its section's size. Persist size per collection across restarts. Start on page one after restart. Within a session, restore page, scroll offset and focus after opening a document or switching sections.
- Pin sidebar, section title, search, filters, table headers and bottom controls. Only list rows scroll in a collection. Keep the existing collapsible intake above Transcripts. At minimum height make the expanded intake independently usable without hiding every row or pushing the pager offscreen. Linked notes have their own bounded list and controls below the continuous transcript.
- Show a live range, total, size selector, previous and next, numbered pages and ellipses for long ranges. Allow direct access to an arbitrary page even in compact layout. Disable unavailable directions. Announce the current page. Distinguish loading, empty collection, no matches and fetch failure with Retry. No growing list, infinite scroll or fabricated page zero.
- Reset to page one on query, filter or order change. On size change keep the former first visible item in view where possible. After deletion clamp to the last available page. New arrivals must not jump the reader to page one. Refresh stable data without discarding the user's position.
- In selection-enabled lists, `⌘A` with list focus selects the current page. A separate action selects the entire matching set with an exact count. Keep text selection native in inputs and reading views. Clear selection on query or filter changes. Confirm whole-set removal explicitly. Destructive controls belong to intents 03 and 04.

## Storage and integration constraints

[store.rs](../../../apps/desktop/src-tauri/src/store.rs) currently enumerates jobs and records. [notes.rs](../../../apps/desktop/src-tauri/src/notes.rs) includes full bodies and snapshots. Design bounded Tauri queries in [lib.rs](../../../apps/desktop/src-tauri/src/lib.rs). Apply filters, search and stable ordering in SQLite before slicing. Return coherent totals, short previews and only required metadata. Resolve full documents by ID on demand. Ignore stale responses after navigation or a jobs-changed event.

Audit every consumer of the old arrays. Global active job counts, course codes, recent shortcuts, the searchable New note picker, linked notes, detail navigation from Processing and off-page source links must still cover the whole applicable set. Do not fetch every body to achieve that. Keep queue execution independent of the page on screen. Specify how the count and rows stay consistent under writes. Choose the query strategy in the design.

## Interactive prototype and review

Build a full footer with inline page numbers and a compact alternative with direct page entry. Include a variant switcher, reset, delayed responses, intake toggle and simulated arrivals/removals. Use the [review procedure](README.md#prototype-review-before-implementation) to provide a local browser entry, screenshots and exact steps. Compare how easily the reviewer can reach page 37 at 800 × 550 and 1200 × 800. Get approval before app changes.

Start with 1,248 records. Expand intake, scroll rows, jump to page 7, open and return, change size, try a short last page and remove its final row. Repeat in Notes, Processing and a transcript with 12 linked notes. Simulate future search and Trash without shipping inactive destinations.

## Acceptance scenarios

| Given | When | Then |
| --- | --- | --- |
| 1,248 records at 25 per page | Open pages 1 and 50 | Ranges are 1–25 and 1,226–1,248, with first and last boundaries enforced |
| 51 rows, many with the same creation time | Traverse all pages twice without writes | Each ID appears exactly once per traversal in the same order |
| Page 7 scrolled partway down | Open a document, return, visit Notes and return again | Same page, item and scroll position are restored |
| Page 7 at 25, first visible item 151 | Change to 50, then change course | Page 4 contains item 151, then the filtered set starts at page 1 |
| A matching job outside the first page | Open its output or find its source in New note | Correct document opens and global counts remain accurate |
| Last remaining item on page 3 of 51 rows | Remove it, then empty the collection | Page 2 appears, then the empty state with no invalid navigation |
| Delayed page 2 response | Request page 3, then let page 2 finish | Page 3 remains visible, including its totals |
| Notes at 25, Transcripts at 10 | Restart offline | Each opens at page 1 with its own saved size |

## Success, cancellation and handoff

Success requires bounded payloads and rendered rows for Small, Medium and Large, keyboard-reachable controls at both sizes, no inaccessible content and all scenarios passing. Inspect IPC payloads and memory, test page math and concurrent writes in Rust, and automate focus, retries and navigation. Verify in native Gist with a new job arriving during reading. Record warm p95 from page selection to usable rows for first, middle and last pages on each [fixture size](README.md#test-fixtures-and-performance-targets). Report the baseline for review. No numeric page-switch threshold has been agreed.

- **Cancel or redesign** if the reviewer must scroll to the end of the library to change pages. Cancelling page entry retains the current view.
- **Stop implementation** if a page boundary hides active work or silently changes document identity.
- **Reject acceptance** for duplicate or missing rows on unchanged data, full-body collection transfers, lost position, clipped controls or any failed scenario.

Prepare one OpenSpec change against [desktop-workspace](../../../openspec/specs/desktop-workspace/spec.md), checking [desktop-processing](../../../openspec/specs/desktop-processing/spec.md) and [transcription-notes](../../../openspec/specs/transcription-notes/spec.md). Include a consumer inventory, state transitions and page-query contracts in design. Apply the [shared evidence and completion rules](README.md#evidence-required-for-each-change), including strict validation, native comparison and owner acceptance.
