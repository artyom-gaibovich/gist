# Proposal

## Why

Students have to scan notes from every course and find the same course again when choosing a lecture. A course with transcripts should be a useful starting point even before its first note exists.

## What Changes

- Give the main Notes collection a Transcripts-style table, searchable course filters, synchronized sidebar shortcuts and sorting by note creation time. Keep New note visible and preserve the reader's place.
- Include completed standalone and combined notes, including older results. Retain the last known course when the transcript disappears and keep unclassified notes readable under All courses.
- Carry selected courses into New note. Let the student narrow or clear that selection locally, search across transcript pages and confirm the source and course before requesting generation. Reject stale choices. Keep direct creation from a transcript.
- Compare a separate source column with a source label under the note title. **Production work requires explicit owner approval of a specific interactive prototype.** Neither layout is selected.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- [`desktop-workspace`](specs/desktop-workspace/spec.md) covers the table, independent course navigation, paging, restoration and refresh.
- [`transcription-notes`](specs/transcription-notes/spec.md) covers course attribution, source selection, cancellation and submission.

## Impact

The [design](design.md) identifies conflicts in the current checkout and covers React navigation, the shared picker and pager, Tauri commands and local SQLite reads. Existing jobs supply course history. No schema migration, new service or change to the provider payload is planned.

[Intent 09](../../../docs/intents/15-12-2026/09-notes-by-course.md) and the [review procedure](../../../docs/intents/15-12-2026/README.md) govern the [tasks and acceptance checks](tasks.md). Keep linked notes compact and preserve existing titles, Markdown reading, intake and Processing. Rename, note text search, sidebar hiding, Trash and release publication remain separate.
