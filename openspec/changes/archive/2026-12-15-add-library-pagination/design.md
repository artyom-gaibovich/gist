# Design

## Context

At `ec9a783`, Gist uses React 19 and TypeScript in a Tauri 2 macOS window with a 1200 × 800 default and an 800 × 550 minimum. The bundled SQLite database is accessed through rusqlite 0.37. The project already uses WebView-local preferences for model, appearance and recent courses. The desktop package has a TypeScript/Vite build and no UI test command. Rust has existing persistence, recovery and note snapshot tests.

`App.tsx` reloads the three complete arrays on startup, destination changes, window focus and `jobs-changed`. Transcripts are filtered and sorted in React before slicing by a growing limit. Notes and Processing render entire lists. A single revision guards successful refreshes while an older error can still update the screen. The current reader and source picker also resolve data from those arrays. Paging only the three commands would leave those consumers with incomplete data.

The workspace baseline requires inline intake, complete course lookup and keyboard selectors. The Processing baseline requires visible progress and recovery, and Notes requires a searchable source picker and bidirectional document links. This design extends those contracts. The inherited `transcriptions` capability describes a web API with its own browse and filter contract. The two YouTube capabilities govern download behavior. Their APIs are independent of these Tauri reads.

## Goals / Non-Goals

- Keep WebView collection data proportional to the requested page, with a separate metadata path for global course codes and active counts.
- Keep collection position, document identity and job execution independent. Keep the existing IDs, tables, queue and cloud-generation entry points.
- Give future search and Trash the same page and navigation contracts. Search matching and ranking, Trash eligibility and mutations belong to their respective changes.

## Decisions

### Collection ownership and current consumers

| Current consumer | Change |
| --- | --- |
| `App.refresh`, `visible`, `limit`, transcript table | Request one transcript page with the selected exact course codes and order. Remove in-memory filtering and Show more. |
| Course count, sidebar All courses, transcript filter picker, intake Course code picker, recent shortcuts and `remember` | Read distinct codes across all recognized records, including filtered and off-page rows. Preserve the existing four recent shortcuts, existing-code validation and fallback priority by newest record per code. Keep the current numeric-aware display sort and support a new nonblank code in intake. |
| Sidebar Processing badge, `Processing` job cards and retry controls | Read the global queued/running count independently of job pages. Page All jobs or Active jobs with the same page size. Preserve attempt IDs, model, stage, source availability, failed-step actions and settings links. |
| `Processing` Open transcript, Open note and New note | Use the output IDs and type, including distinct actions for a combined job's shared ID. Carry the job page and the triggering action as the return destination. |
| `App.openRecord`, `openNote`, transcript reader, note reader, copy and Create another note | Resolve metadata and full content by typed ID irrespective of the current list filters. Derive a saved note's source availability from its link. Keep absent sources readable as notes and disable their regeneration. Guard pending detail fetches by navigation identity. |
| `App` Notes destination and `NoteList` | Render only the requested completed-note summaries. Use one summary row renderer for Notes and linked notes. |
| `App.linked` beneath transcript detail | Request completed notes for the open transcript ID. Share the linked-notes size preference across transcripts and keep independent session state per source ID. |
| `Composer` source labels, validation and transcript-detail preselection | Search across all records in a bounded source picker. Select by ID, use metadata to distinguish duplicate labels, resolve the initial ID independently, and request a usability result instead of copying transcript text into the picker. |
| Enqueue, recording retake, retry, note submission, window focus and `jobs-changed` | Invalidate relevant reads and refresh the active surface and global summary. Keep existing recording/intake behavior, queue wake-ups and provider disclosure. Keep queue failures visible as operation errors. |
| Rust tests using `store::library`, `store::jobs` or the internal full-note list | Keep coverage of stored outputs and recovery by switching assertions to paged reads or direct detail queries. Remove superseded unbounded Tauri registrations after consumer migration. |

### Tauri read contracts

Use the existing Tauri invoke boundary and typed Rust/TypeScript DTOs. Proposed names describe the interface to implement.

| Command | Input | Result |
| --- | --- | --- |
| `collection_page` | Discriminated scope (`transcripts`, `notes`, `jobs`, `linkedNotes(recordId)`), one-based page, size, scope-specific filters and order, optional resize anchor as typed ID | `{ rows, matchingTotal, collectionTotal, size, page, pageCount, range }`. `page` and inclusive `range` are null when there are no matches. `collectionTotal` is the count before user filters within that collection, so linked notes count within the given source. |
| `workspace_summary` | None | Global active job count and course metadata, limited to unique codes and the ordering metadata for recents. This is a set of course labels, with no document rows or bodies. |
| `transcript_detail`, `note_detail` | ID, interpreted by the typed command | One document or an explicit missing outcome. Transcript metadata and validated ordered speech are read together. A saved note includes its persisted body, snapshot and source availability. Storage faults return a retryable error. |
| `note_sources_page` | Local title/course term and one-based page | At most 25 metadata-only source options with typed ID, title, course and creation time, counted before slicing. Paged keyboard navigation covers all exact matches to the picker predicate, including duplicate labels. An ID suffix can disambiguate otherwise identical display metadata. |
| `note_source` | Transcript ID | One option with source usability or an explicit missing outcome. Share segment validity rules with the existing transcript read and keep `create_note` validation at submission. |

Transcript summaries need ID, title, course and creation time for the existing columns. Note summaries project ID, source ID, label, creation time, prompt name, provider, model and a preview. Produce the preview from no more than 110 Unicode characters plus an ellipsis when truncated, using at most one extra character to detect truncation. Job summaries carry stage, status, attempt, error, source-kind and missing indicators, output IDs, destination and recovery metadata needed by the card. File existence checks for job rows run only for the selected page, outside its SQL read transaction once paths and row metadata have been captured. Notes and jobs collections never return a full note snapshot, transcript text, credentials or input file paths. Any explicitly opened detail is loaded separately.

Keep the existing source picker's case-insensitive substring behavior for title and course, including Unicode, in the native query. Compare literally with a bound term, using Unicode lowercase on both operands via a rusqlite scalar function if needed. This can use the existing crate's `functions` feature. Picker page controls share the existing selector's arrow, Enter, Escape and focus-return behavior. They offer continuation even when the first 25 labels match the same title. Whole-library search semantics belong to intents 01 and 02.

### SQLite paging and concurrent writes

Use bound `LIMIT`/`OFFSET` queries so any page number is addressable directly. A cursor would require visited anchors or a separate rank query for arbitrary page entry. Match the collection first, then apply its query predicate and ordering. Count matching rows, resolve the effective page or resize-anchor rank and read the row projections inside one short read transaction on one connection. Use the same filter definition for count, rank and slice. Use a single logical row per entity, with existing one-to-one job and note joins. The separate summary command has its own committed view, scoped request generation and refresh. Active counts count jobs, never displayed rows.

- Use the existing order keys to preserve display order. Transcripts use `records.created DESC, records.rowid DESC` or both ascending. Notes and linked notes use `notes.created DESC, notes.rowid DESC` for saved notes with bodies. Processing and its Active jobs filter use `jobs.rowid DESC`, matching the current insertion order even if the clock changes. The picker uses transcript newest-first ordering. Row IDs used as SQL sort keys never act as document identities. The supported identifier is entity type plus the existing text ID.
- Accept only positive whole-number pages, valid sizes, known scopes and allowed filter/order values. Use checked integer math for page counts, inclusive ranges and offsets. A valid requested page above the available count is clamped server-side before the row query. The UI rejects invalid direct entry against the currently known page count. Concurrent removal can still clamp an entry that was valid at submit time.
- For a size change, find the old first visible ID under the same predicate and stable order in the current snapshot. Its zero-based rank determines the new page. If it disappeared, use the former first-visible ordinal with the new size and clamp. Keep the anchor visible after the new rows commit.
- Use exact, case-sensitive equality for existing course filters. For future search, the collection-specific predicate and ranking must run before counting or slicing. Parent IDs scope linked notes. Future Trash uses typed entities, its independent size and a deterministic order with a unique tie break.
- Start the read after app initialization. Separate opening a read connection from `store::open`'s existing transactional schema initialization so a page request does not execute DDL. Keep reads short and database work off the UI thread. Consider counts and rows one result even if the writer commits between statements on another connection. An error produces a retryable read failure rather than a partial or mixed page.

### Session state and request ordering

Use one React pagination state contract keyed by collection and by parent for linked notes. Save only the page size per collection in versioned localStorage preferences. Validate persisted values against each collection's choices and fall back to defaults independently. Store scroll and the focused row/action as typed IDs with a viewport offset and keep the raw scroll position for fallback. Retain the current document's scroll separately from collection rows. Capture the origin before a cross-link or a document open, and allow explicit return to that origin. Sidebar navigation restores the target section's session state. Cache position, with payloads limited to visible or currently loading surfaces and the current reader.

| Action | State transition |
| --- | --- |
| Launch | Load saved sizes. Initialize every section on page 1. |
| Previous, Next, number or valid committed entry | Request the target page. On success start its rows at the top and announce the new range and page. Invalid input stays in the entry control, and Escape discards the draft and restores focus. |
| Change query, exact course filters, job filter or sort order | If the normalized value changed, request page 1 and reset row position. Query or filter changes clear any selection. Initial production query changes apply only to the New note picker. |
| Change size | Save the validated size and request using the former first visible ID. Restore the anchor after the new page commits. |
| Open detail, follow a source link or change sections | Save the origin, invalidate abandoned requests and load the destination by its scope or typed ID. On return restore its page, scroll and focused control after rows mount. If the ID is gone, restore the valid page and use its first available row or pager control for focus. |
| Focus, queue event or successful local write | Invalidate affected in-flight reads immediately and coalesce repeated refresh dispatches. Refresh a visible collection at its current page. Preserve its anchor and focus where possible and leave a loaded reader's identity and scroll in place. Refresh hidden collection positions on return. |
| Removal or failed request | Apply a clamped page and exact new range together. When empty, show empty collection or no matches with no numbered page. For a current failure expose Retry for the intended page and filters. An existing view displayed during refresh retains its own coherent rows and range until the new request succeeds. |

Give each read surface a generation that advances when its scope, page, filters, order or invalidation changes. Capture scope and generation at dispatch. Apply successful and failed responses only when both still match, including totals and loading state. Reissue an affected pending opening by the same typed ID after an event. When checking link availability for a loaded document, update only relevant metadata without remounting the reader. Register queue event listeners before the initial fetch. The queue stays driven by SQLite and wake-ups, independent of navigation.

Use typed IDs for any selection-enabled consumer. A selection of visible rows captures that page's identities. A distinct all-matches selection uses the collection and matched query/filter scope with its exact count. Prototype both scopes with fixtures. Any future destructive consumer must freeze and revalidate the confirmed typed target set before writing. Production selection and removal actions land with the respective Trash intents.

### Layout and prototype approval

Use a bounded-height layout for collection screens, with fixed heading, controls, list headers and footer and a dedicated row scroller with a minimum row area. At minimum height, cap the expanded intake and scroll within it independently so source controls and form errors stay usable. Readers keep normal continuous vertical scroll. Linked notes use a bounded nested row region and controls below the transcript. Reuse the theme/accent tokens and ensure focus remains visible inside scrollers and after popovers close.

Prototype a full footer with inline numbers and ellipses and a compact footer centered on direct page entry. Both support reaching page 37 with the same fixtures, accessible range and boundary states. Draft layout, responsive placement and the Active jobs control are subject to recorded owner approval. Prototype binaries and live data are unnecessary. The prototype task delivers a standalone local browser entry under `docs/prototypes/08-library-pagination/`, with simulated writes, delayed responses and future search/Trash. Record the chosen version, adjustments and approval date in the change before any production work. Return material deviations to the owner for review.

On 2026-12-15 the owner approved variant A, the numbered footer with a Go to page dialog, at both viewport sizes. The narrower layout keeps the two-row footer shown in the prototype. The owner requested no adjustments. [Prototype review and browser evidence](../../../../docs/prototypes/08-library-pagination/README.md).

## Risks / Trade-offs

- **Deep offsets and exact counts** can scan metadata at larger volumes. Measure on realistic Small, Medium and Large data, inspect query plans and report first, middle and last page timings. This change starts with current indexes and sets no page-switch latency threshold.
- **Rows shift between requests** after writes. Each response is coherent for its snapshot, and the unchanged dataset guarantees repeatable traversal. Refresh the valid page without remapping a document to a different ID.
- **Active work and recovery may fall outside a page.** Keep the global badge and a directly reachable Active jobs view. Treat any hidden active work or changed output identity as a stop condition.
- **Tall intake, job cards or errors can crowd controls.** Use the prototype to check scroller boundaries, keyboard focus and the minimum row area. Compare the approved browser interaction with the native WKWebView before acceptance.

## Migration Plan

The initial design requires no schema migration, data backfill or new production dependency. Upgrade in place through the existing startup path, then register bounded reads and switch their consumers together. New size preferences are additive and ignored by earlier builds. Rolling back the app can use the existing SQLite schema with the saved library intact.

Verify previous schema fixtures on disposable copies before changing storage access. Compare counts, IDs, segment order and contents, note bodies, links, timestamps, custom prompts, defaults, job states and snapshots before and after. Exercise reopen, repeated initialization and an injected failure followed by recovery. If profiling justifies an index or another schema change, record the migration and rollback here and exercise upgrades before that change. Use isolated synthetic data and mocked generation for verification.
