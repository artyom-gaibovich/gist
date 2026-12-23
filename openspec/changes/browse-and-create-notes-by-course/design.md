# Design

## Context

The [proposal](proposal.md) targets the desktop app. These conflicts were checked before choosing an approach, against local HEAD `a173484` plus working edits, the active Markdown change and the locally available `origin/main` at `39e063c`.

| Current behavior or dependency | Conflict with intent 09 |
| --- | --- |
| [App.tsx](../../../apps/desktop/src/App.tsx) shares one sidebar selection with Transcripts. A shortcut calls `filter`, writes a single course to intake and navigates to the library. Ordinary navigation calls `resetNote` when idle. | Reusing these handlers changes destination, draft course or combined-note instructions. Even entering Notes can discard part of a draft. |
| [Notes.tsx](../../../apps/desktop/src/Notes.tsx) renders the same preview buttons for Notes and linked notes. [App.css](../../../apps/desktop/src/App.css) gives the first table heading 62% width. | Replacing both lists breaks linked notes. Copying that width can crowd out source and template at 800 × 550. |
| [Pagination.tsx](../../../apps/desktop/src/Pagination.tsx) and [collection.rs](../../../apps/desktop/src-tauri/src/collection.rs) accept only the bare Notes scope. Notes sort newest first. The global course list comes from live records. | Filtering rendered rows gives wrong totals and misses other pages. Courses with only retained notes are absent from the picker. |
| [notes.rs](../../../apps/desktop/src-tauri/src/notes.rs) and page summaries use the note job's name as `title`. Cards prefix the captured template. The separate rename work at `772b4d2` exposes independent `title` and `sourceLabel`, absent here and on the inspected main refs. | Treating the current field as an independent note title loses the distinction between note and lecture. |
| The [index](../../../docs/intents/15-12-2026/README.md) marks 07 complete. This checkout has a plain reader and an [active Markdown delta](../render-markdown-notes/specs/transcription-notes/spec.md). The inspected remote-tracking ref contains NoteReader and readable excerpts. | A local plain-text round trip cannot prove 09.5. The Markdown delta also expects readable excerpts in both lists. |
| Source search takes only term and page. The picker resets its term on open. The selected ID resolves separately. Submission checks speech but has no course constraint. | Adding a filter only to visible choices can leave an excluded ID enabled or restore it after a late lookup. |
| The project map mentions SQLite v4. [store.rs](../../../apps/desktop/src-tauri/src/store.rs) here also contains the v5 provider limit upgrade and nulls the note's record link on source deletion. | A schema assumption or required join to live records could hide existing results. |

## Goals / Non-Goals

Keep one definition of course membership for page queries, counts, summaries and detail. Keep course selection independent in Transcripts, Notes and each composer. Reuse 08 for navigation and 07 for reading. Keep variant C intake, Whisper defaults, Keychain and the [processing contract](../../specs/desktop-processing/spec.md) intact. No new rename, reader, sidebar toggle, search index, Trash workflow, web endpoint or cloud operation.

## Decisions

### Resolve note identity and course on local reads

Start with completed notes (`body IS NOT NULL`). Join the job by `notes.job` and left join the live record and its job via `notes.record`. Use the live course, then the retained note job course, then unknown. Treat blank codes as absent. Combined jobs retain their intake course and attach the record on speech commit. Standalone submission copies the source course to its own job. Both survive loss of the record link. This avoids backfilling history. No title parsing or synthetic course code.

Expose nullable course, live source ID or null, source label, display title and captured template as distinct summary values. Keep detail consistent. Prefer 05's independent title and 06's live or retained source label when integrated. On a legacy base, present the existing card title (template · historical job name) and resolve the source label separately from the live name or retained job name. Adapt at one boundary and never write that fallback or prefix an independent title. Preserve existing contextual actions wherever available. Use fixtures for both contracts. Verify the integrated Markdown reader before accepting 09.5.

Extend `workspace_summary` with Notes course options from the union of transcript codes and known completed-note courses. Keep the existing transcript options and global active counts intact. Use the same four-shortcut limit and recent ordering, scoped to applicable codes. An orphan-only course can be selected in Notes and carried into the composer, where zero sources is a valid result.

### Extend bounded Tauri queries

| Consumer | Contract |
| --- | --- |
| Main `collection_page` | Notes scope adds deduplicated, sorted exact courses and newest/oldest order. Omission defaults to all and newest. Match any selected code. Sort by `n.created`, then unique `n.job` in the same direction. Unknown courses qualify only without a restriction. |
| Linked notes and readers | Keep the parent ID, independent sizes and linked ordering. Resolve full documents by typed ID outside filters. Preserve bounded readable excerpts in both lists, with a compact keyboard-accessible excerpt in the main table. |
| `note_sources_page` | Add courses to term and page. Apply course membership AND (existing Unicode-lowercase literal title OR code match) before the 25-row page. Keep existing stable transcript order. |
| `note_source` and `create_note` | Resolve by transcript ID. Pass the composer's allowed courses to submission as a local constraint. Derive job metadata and speech from the validated record. |

Use bound parameters for both source predicates. Extend the single-filter query binding so count, anchor rank and page IDs share the same predicate. Read unfiltered collection total, matching total, range, IDs and bounded summaries in one read transaction. Keep note bodies and prompt snapshots out of pages. Reserve the same conjunction point for future 02 search. Client-side filtering cannot establish a global order or a coherent count.

### Separate navigation state

Reuse Collection, Picker, sticky headers, theme tokens and typed row actions. Give Notes its own course set and order in App. Toolbar changes toggle codes, All courses clears, and a shortcut replaces the set. Reflect the active selection in both surfaces. Avoid intake setters and navigation resets during Notes round trips. Retain the draft in memory, including opt-in and instructions, with the destination visible and submission still explicit. Preserve existing resets on deliberate intake changes and successful intake.

Use the canonical Notes scope in the existing bookmark and request signature. Reset on a changed scope, preserve the first visible note on resize, and restore scroll and `note:<id>` focus after the matching page mounts. Save the New note trigger separately for cancellation. Keep Notes size 10 and linked size 5 by default. Parameterize the generic no-match message for selected courses, including when the entire library has zero notes. Keep loading, failure with Retry and zero results distinct. Reject late successes and failures by request ticket and revision, including refresh after a job event.

### Isolate selection from generation

Copy courses on New note. Direct ID routes start unrestricted with that source resolved regardless of prior Notes filters. Keep the term in composer state so reopening the source picker after a course change can preserve the search. Reset picker page on term or course changes. Paging and text search affect choices only. Retain a verified source while its course remains eligible.

On course changes invalidate outstanding lookups, clear excluded choices immediately and disable submission for unresolved selections. Key page requests by courses, term, page and revision, and selected-source checks by ID, scope and revision. Use a fresh ticket for each retry. A stale response cannot restore a discarded selection. Back discards the local draft and restores the origin.

On explicit Create note, guard against duplicate submission. In the enqueue transaction recheck the record, current course membership and usable speech before inserting the job and snapshot. Reject mismatches without waking the queue. Never send filter values or search text to the provider. Keep successful submission routed to Processing, with the result visible on refresh wherever it matches. Combined intake retains its own explicit consent, speech-first commit and interruption rules.

## Risks / Trade-offs

- Crowded rows → Compare a dedicated Source transcript column and a source line below the title with more template space. Test long labels and excerpts beside Transcripts. Leave placement to prototype approval.
- Source metadata changes → Current code has no course reassignment. If a future feature changes courses, its owner must preserve the latest known value before detaching a source. Stop if real fixtures contradict the retained-job assumption.
- Extra joins → Measure large fixtures and keep page reads bounded. Revisit the plan before adding storage or indexes.

## Migration Plan

No schema or content change is planned. Verify the actual integration base and compare disposable libraries before and after read-only operations and reopen. Isolate any prerequisite upgrade from these comparisons. Roll back the paired React and Rust changes together, leaving saved results intact. If storage changes become necessary, stop for design review and prove upgrade, repeated initialization and injected failure recovery on disposable copies first.

## Prototype decision

On 2026-12-23 the owner approved [prototype B v1](../../../docs/prototypes/09-notes-by-course/index.html?variant=B) without adjustments. Show a labeled source line under the note title at both sizes and give the template the extra space. Keep the paged source list visible beside the composer fields.
