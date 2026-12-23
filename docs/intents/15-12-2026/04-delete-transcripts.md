# 04 · Delete transcripts and preserve linked notes

## Problem, baseline and goal

[App.tsx](../../../apps/desktop/src/App.tsx) can open a transcript and start a note but cannot remove the transcript. A user should be able to clear a lecture from the library, recover it later, or permanently remove the saved speech while keeping independent study notes. Deleting a transcript must never delete the user's original media.

[SQLite storage](../../../apps/desktop/src-tauri/src/store.rs) deletes segments with the record and sets note references to null on physical deletion. This supports the [existing source-removed contract](../../../openspec/specs/transcription-notes/spec.md) but cannot restore links after an ordinary move. [notes.rs](../../../apps/desktop/src-tauri/src/notes.rs) needs a valid source when saving a generation response. A careless deletion can lose a paid result.

Extend the single [03 Trash](03-delete-notes.md) using [08 pagination](08-library-pagination.md), [06 live labels](06-rename-transcripts.md), [05 note identity](05-rename-notes.md) and [01 search](01-search-transcripts.md). No second bin, automatic expiry, implicit job cancellation, bulk deletion of linked notes or deletion of original media.

## Required lifecycle

| Transcript | Ordinary library and source picker | Surviving note | Processing |
| --- | --- | --- | --- |
| Active | Searchable, readable and selectable | Current source link and eligible generation | Open transcript |
| In Trash | Excluded, readable from Trash | Retain source ID and label, show Source in Trash, disable generation | In Trash with bin navigation, no retry using that source |
| Restored | Original ID, speech, tags, course and creation time return | Links resolve again without duplicating notes | Open transcript and eligible manual retries return |
| Permanently deleted | No record, segments or derived transcript search data | Keep last source label and Source unavailable, disable generation | Deleted without a broken link or source retry |

A note has its own lifecycle. A trashed note stays trashed when its source returns. Restoring a note while its source is trashed or gone must respect the corresponding state above. Keep note body, title, provider, model, template snapshot, instruction and timestamp. Search by retained source label remains valid in Notes. Keep minimal job history and independent access to surviving outputs. Never recreate a source by matching titles.

## Interactions and concurrency

- Expose Move to Trash through visually separated `…` and secondary-click actions in rows and detail. Move an eligible single item immediately, update all affected views and show Undo for 8 seconds. Restore through Trash after timeout or restart. Undo restores the actual changed set once. Repair the active page and restore useful focus after a removal.
- Support Shift range selection and `⌘A` for the focused list page, followed by an explicit Select all matching action showing the exact count. Changing query or filters clears the selection. Always confirm moving the whole matching set. Keep query, ordering and other filters stable where possible.
- Extend Trash with All, Transcripts and Notes, local title search, deletion-date order, type and date labels, paged browsing, independent restore, bulk operations and Empty Trash. Always confirm permanent removal with actual counts, irreversibility, retained-note impact and Cancel. A filtered bin must make the scope of Empty Trash unambiguous. A mixed purge acts only on explicitly included notes.
- Block removal during queued or running generation for **any** linked job, including combined and standalone requests. Explain why. For 20 chosen with two busy, offer Cancel or Move 18 to Trash. If none are eligible, explain and perform no write. Revalidate the exact approved IDs and eligibility atomically. If the set changes, never silently widen or partially execute it. A technical failure rolls back the full confirmed operation.
- Close races in both directions. Generation, queued work and retry must not start against a trashed source. A valid request already in flight must be able to finish. A failed or interrupted attempt does not by itself block removal. Restore only enables an explicit retry, retaining the existing possible-charge warning. Never retry automatically.
- Preserve user-selected files and separately downloaded media. Keep existing application-managed microphone and temporary-media cleanup separate from library deletion. Do not retain a hidden transcript copy in job history or an index after purge. Describe how to handle unfinished request metadata without harming surviving jobs or snapshots.

## Two interactive prototypes

Compare a contextual bulk banner with eligibility counts and a review dialog grouping eligible and blocked items. Both include ordinary immediate moves, 8-second Undo, shared mixed Trash, source labels, active requests, interrupted retries, purge confirmations and simulated rollback. Provide a locally openable page, reset and [review materials](README.md#prototype-review-before-implementation).

Start with a renamed lecture, two available notes and one trashed note. Move and restore in different orders, inspect Processing, then permanently delete the lecture. Try the 20/18/2 case, change job state during confirmation and trigger storage failure. Compare how easily the reviewer can predict exactly what survives at both window sizes. Require approval before code changes.

## Acceptance scenarios

| Given | When | Then |
| --- | --- | --- |
| A source with multiple notes from both generation paths | Move the source and restart offline | Notes remain readable and copyable with Source in Trash, no active source or generation action |
| Source and note both trashed | Restore either first, then the other | Each changes independently and the original link resolves when both are active |
| A renamed source and an unrelated item with the same title | Purge the first and reopen a surviving note | Last known label and Source unavailable appear, no incorrect link or regeneration |
| A queued standalone request or a running combined request | Try to move its source | Removal is blocked with an explanation and the result can still commit |
| 20 selected, two busy | Cancel, then explicitly confirm the 18 eligible IDs | First nothing changes, then exactly 18 move and Undo restores those 18 |
| A job starts after selection or a database write fails midway | Confirm the stale or failing batch | No partial commit or missing active input, refreshed eligibility or error is shown |
| An interrupted attempt | Move, restore and inspect retry after restart | No background submission, explicit retry is available only after restore |
| A mixed bin with shared job IDs | Permanently remove only a transcript | Its segments disappear, the note remains recoverable and original file bytes are unchanged |
| The final row on the last page | Move it, then use Undo | Valid ranges, totals and search membership update after each step |

## Verification, cancellation and handoff

Inspect [queue.rs](../../../apps/desktop/src-tauri/src/queue.rs), [Processing.tsx](../../../apps/desktop/src/Processing.tsx) and every generation entry point. Test competing operations with controlled mock providers, migration rollback, foreign keys, batch atomicity, orphan snapshots and both restore orders. Check search, course options, New note picker, navigation and history after offline restart. Compare test media hashes before and after permanent deletion. Require warm p95 ≤ 200 ms per single move and restore.

- **Redesign** if reviewers cannot predict what happens to linked notes or which busy sources are excluded.
- **Stop** on media mutation, lost provider response, automatic retry, unexpected cascade or partial commit.
- **Reject** if Cancel changes data, links remain stale, purged speech is searchable, blocked actions are reachable or required checks fail.

Prepare one OpenSpec change extending [desktop-workspace](../../../openspec/specs/desktop-workspace/spec.md), [desktop-processing](../../../openspec/specs/desktop-processing/spec.md) and [transcription-notes](../../../openspec/specs/transcription-notes/spec.md). Include a state matrix and race tests. Apply the [shared completion rules](README.md#evidence-required-for-each-change) with explicit final owner acceptance.
