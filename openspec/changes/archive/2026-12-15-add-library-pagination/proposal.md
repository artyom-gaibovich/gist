# Proposal

## Why

Gist fetches whole collections and grows the transcript list in increments of 50. Users need to reach a known page without scrolling to the end and return from reading to the same place. Search and Trash will use the same paging rules when their own changes land.

## What Changes

- Add fixed, keyboard-accessible paging to Transcripts, Notes, Processing and the notes linked to a transcript. Preserve the inline intake above Transcripts and continuous document reading.
- Save page size independently per collection and restore page, scroll and focus within a session. Handle out-of-order responses, background arrivals and pages that disappear after removal.
- Read bounded summaries and exact totals from local SQLite. Resolve documents and note sources by ID. Keep the global active-job count, course pickers, recent shortcuts and retry actions available across page boundaries.
- Define the paging and selection rules for future search and Trash. Prototype those consumers with fixtures. The shipped destinations in this change are Transcripts, Notes and Processing, with linked notes inside transcript detail.
- Compare two interactive pager designs and obtain explicit owner approval before changing the app.

## Capabilities

### New Capabilities

### Modified Capabilities

- `desktop-workspace` adds the shared paging, navigation and selection contracts, including the relationship between the fixed collection layout and the inline intake.
- `desktop-processing` keeps work status, recovery and output navigation available across paged job history.
- `transcription-notes` adds bounded note lists and source lookup across the transcript library, preserving offline access to saved notes and their sources.

## Impact

- React workspace state and layout in `App.tsx` and `App.css`, with related changes in `Notes.tsx`, `Processing.tsx` and the New note use of `Picker.tsx`.
- Local Tauri read commands in `lib.rs` with queries over the existing SQLite tables in `store.rs` and `notes.rs`. Queue notifications drive refresh while queue execution stays independent of the visible collection.
- No production dependency, database schema change or publication is planned. The inherited web transcription and YouTube contracts are outside this change.

Product scope and acceptance scenarios come from [Intent 08](../../../../docs/intents/15-12-2026/08-library-pagination.md) and its [shared evidence rules](../../../../docs/intents/15-12-2026/README.md#evidence-required-for-each-change).
