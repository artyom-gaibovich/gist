# 03 · Delete notes and introduce Trash

## Problem and outcome

Experiments with prompts produce several results per lecture. Today [NoteList](../../../apps/desktop/src/Notes.tsx) only opens results and [lib.rs](../../../apps/desktop/src-tauri/src/lib.rs) has no note removal command. Users need to clean up their library, recover an accidental removal after restart and deliberately erase a result without touching the recording or its other notes.

This change owns the shared Trash destination and operations for **completed notes**. [04](04-delete-transcripts.md) extends them to transcripts. Reuse [08 paging](08-library-pagination.md), [05 titles](05-rename-notes.md), [07 reading](07-render-markdown-notes.md) and [02 search](02-search-notes.md). No automatic expiry, cloud deletion, task cancellation, prompt deletion or secure disk erasure claim.

## Shared interaction rules

- Add Trash near Settings in the sidebar. Provide All, Transcripts and Notes filters when both types exist. During note-only delivery avoid a dead transcript filter. Search deleted titles locally, order by deletion date and show type, title, deletion time, Restore and a destructive action. Use 25 rows by default with 10/25/50/100 options. Show empty, no matches, pending, failure and retry states.
- Offer Move to Trash through `…` and secondary click from Notes, linked note cards and detail. Separate it visually from Open, Rename and Copy. On a single successful move return to a valid list and show `Note moved to Trash` with Undo for 8 seconds. No initial confirmation. Undo restores exactly that operation's items. After expiry use Trash. Dismissing a notice never purges data.
- Keep trashed documents readable offline from Trash. Remove them from active lists, linked lists, normal search and normal navigation. Restore with original ID, timestamps, title, body, snapshot and valid links. Reinstate search visibility and update counts. If the source is missing, restore the note with its retained label, unavailable state and disabled regeneration.
- Support selection without permanent checkbox clutter, range selection with Shift and selection by keyboard. `⌘A` with list focus selects the current page. Offer a separate action to select all matching items, show the exact count and provide Clear selection. Scope selections by type and ID. Query or filter changes clear them. Confirm moving the entire matching set. New matches after confirmation must never be silently included.
- Provide bulk move, restore and permanent deletion. Revalidate targets before writing. Apply the confirmed eligible set atomically. On technical failure keep all original states, explain the error and offer retry. Prevent duplicate writes or repeated Undo from creating duplicate results.
- Always confirm Delete Forever and Empty Trash with irreversible wording, exact counts and explicit Cancel. Show the real scope even when filtered. Distinguish clearing the entire bin from deleting selected matches. No Undo for a purge. Keep the trashed item untouched on cancellation.

## Data integrity and dependencies

[store.rs](../../../apps/desktop/src-tauri/src/store.rs) stores note requests and results together. A combined note can have the same ID as a transcript. [notes.rs](../../../apps/desktop/src-tauri/src/notes.rs) also stores standalone attempts. A pending request with no body is never a deletable saved note. Preserve unrelated generation settings and historical results. Purge only the selected note's stored content, its private snapshot and derived search data. Preserve shared job identity, transcript segments, source media, reusable templates, credentials and siblings.

[Processing.tsx](../../../apps/desktop/src/Processing.tsx) currently offers Open note for completed generation. Track availability of each output separately. Show In Trash with navigation to Trash, restore Open note on recovery and show Deleted with no broken action on purge. Preserve minimal operational history and any surviving Open transcript link. Never make a removed output appear retryable or trigger a provider call. Account for joins that currently infer job kind from note existence.

## Two prototypes and review

Compare a contextual selection toolbar with leading checkboxes revealed on selection, and a dedicated selection mode with a persistent action strip. Show the shared bin, title search, filtered Empty Trash, single and bulk flows, timed Undo, permanent warnings and a write failure. Simulate future mixed-type rows with shared IDs. Provide a locally openable resettable page following the [review procedure](README.md#prototype-review-before-implementation).

Move a linked note, undo, repeat and let the notice expire. Restore it through Trash. Select one page, expand to all matching results and cancel. Purge one note, inspect Processing and the surviving transcript. Compare keyboard reachability and clarity of scope at both window sizes. Obtain approval before production changes.

## Acceptance scenarios

| Given | When | Then |
| --- | --- | --- |
| Two notes for one transcript | Move one from detail | Only that result disappears from active surfaces, the other note and transcript remain readable |
| A successful move | Undo within 8 seconds, then try the same action again | One original result exists with no duplicate |
| Expired Undo and an offline restart | Search Trash by title and restore | All original data returns, including relationships, search and creation date |
| A page of 10 out of 64 matching notes | Select page, expand to all, then change filter | Counts progress from 10 to 64 to zero with no writes |
| A combined note sharing its transcript ID | Confirm permanent deletion | Only note content and derived data disappear, transcript and job history survive |
| A filtered bin with more hidden items | Choose Empty Trash and cancel | Warning states full count, no rows change |
| A bulk restore with an injected write failure | Retry after rollback | No partial state on failure, then every chosen result restores once |
| An interrupted attempt and a completed note | Inspect selection and Processing after removal | Only completed result was eligible, no phantom Open note or implicit retry |

## Verification, cancellation and completion

Run Rust transaction and migration tests with standalone, combined, orphan and pending rows. Compare IDs, segment and snapshot contents before and after each operation. Exercise timer boundaries, focus, selection scope, paging, cancellation and refresh in UI tests. Check a native offline restart and timed operations. Require warm p95 ≤ 200 ms each for a single move and restore, and no active-search leakage.

- **Redesign** if users cannot distinguish recoverable removal from permanent deletion or predict affected counts.
- **Stop** on data loss outside the confirmed set, a broken shared job or partial commit.
- **Reject** if Cancel mutates data, Undo targets the wrong note, recovery fails, links break or timings fail.

Prepare one OpenSpec change across [transcription-notes](../../../openspec/specs/transcription-notes/spec.md), [desktop-workspace](../../../openspec/specs/desktop-workspace/spec.md) and affected [Processing](../../../openspec/specs/desktop-processing/spec.md) scenarios. Describe availability transitions and shared bin semantics. Complete the [required evidence](README.md#evidence-required-for-each-change) and obtain owner acceptance.
