# 09 · Notes by course

## Problem and outcome

As lectures accumulate, finding one course in Notes means scanning a long list of similar previews. Transcripts already has a compact table, a searchable course picker and date sorting. In [App.tsx](../../../apps/desktop/src/App.tsx), Notes opens an unfiltered collection. The composer in [Notes.tsx](../../../apps/desktop/src/Notes.tsx) searches transcripts across the whole library.

A student should be able to select a course, scan its notes, and create a note from a lecture in that course without entering the course code again. This should work even before the course has its first note.

## Decisions and dependencies

- Use the Transcripts table as the visual reference for the main Notes page. Match the toolbar, column headings, row spacing, course badges, focus and hover states, and pagination. Lead with the note title. Show Course, Source transcript and Created. Keep the template identifiable when several notes share a lecture. Keep provider and model details available in the reader.
- Keep New note visible above the table. Use the existing searchable Course picker with single or multiple selection, All courses to clear, and Sort by for newest or oldest note first. Include courses with transcripts but no notes. Keep the controls usable with the [sidebar hidden](10-hide-sidebar.md).
- On the Notes page, sidebar course shortcuts filter Notes and reflect the toolbar selection. Preserve the previous Transcripts filters and intake draft. Opening a note and going back restores the Notes filters, order, page, scroll and focused row.
- Associate each note with its source transcript's course for both combined and standalone generation. Include existing notes. If a source disappears, retain its last known course when available. Keep notes with unknown courses readable under All courses. Never infer a course from a title.
- Start New note with the selected courses. Let the user change or clear the course filter inside the composer without changing the library view. Apply it alongside transcript search across all source pages. If the chosen transcript falls outside the new selection, clear it and disable submission until a usable transcript is selected. Creating from a transcript still opens that specific source.
- The chosen transcript determines the course of the finished note. Show the course before submission. Only an explicit Create note request starts generation. Preserve the current processing flow, [note titles](05-rename-notes.md), [Markdown reader](07-render-markdown-notes.md) and compact linked notes in transcript detail.
- Use [08](08-library-pagination.md) to filter and order before paging. Reset to page one on filter or order changes and update the matching count. Later [note search](02-search-notes.md) applies within the selected courses.

## Prototype and review

Compare two Transcripts-style tables. Give the source its own column in one and place it under the title in the other, leaving room for the template. Use the same lectures, long titles, duplicate names across courses and several notes from one source. Show the filtered composer and a course with no notes in both.

Follow the [browser review procedure](README.md#prototype-review-before-implementation). Compare each variant side by side with Transcripts at both window sizes. Ask the reviewer to find a lecture, distinguish two notes, and create the first note in another course. Obtain approval before production changes.

## Acceptance scenarios

| Given | When | Then |
| --- | --- | --- |
| Notes from three courses span several pages | Select two courses and sort oldest first | Page one shows the earliest matching notes across both courses, with accurate totals and no third-course rows |
| A course has lectures and no notes | Select it in the sidebar and choose New note | Notes stays active, explains the empty result and offers only that course's lectures in the composer |
| Two courses have a lecture with the same title | Filter to one, search by title and submit a simulated request | The selected transcript ID is used and the completed note appears under its course |
| A transcript is selected | Change to a different course, then cancel | The stale choice cannot be submitted, no job starts and the original Notes view returns |
| A filtered table is on page two | Open a Markdown note and go back | The same row has focus with the filters, sort and position intact |
| An older note has no available source | Clear the filters and open it offline | The body is readable and the missing source is clear |
| A previous course query is slow | Switch courses before it returns | Rows, count and controls agree with the latest selection |

## Verification, cancellation and completion

Test paged queries and source selection with local fixtures. Exercise both creation paths with a simulated provider. Check keyboard navigation, empty results, retry after a load failure and cancellation. Compare existing note IDs, bodies, titles and snapshots before and after the change.

- **Redesign** if readers cannot distinguish a note from its source or must reselect a course to create its first note.
- **Stop** if filtering changes stored content or initiates a provider request.
- **Reject** if any page leaks results from another course, a valid note disappears from All courses or a stale source can be submitted.

Prepare one OpenSpec change covering [desktop-workspace](../../../openspec/specs/desktop-workspace/spec.md) and [transcription-notes](../../../openspec/specs/transcription-notes/spec.md). Complete [all five verification levels](README.md#evidence-required-for-each-change) and obtain explicit acceptance.
