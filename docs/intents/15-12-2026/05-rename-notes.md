# 05 · Rename notes

## Problem and outcome

Several notes generated from the same lecture can look identical. In [Notes.tsx](../../../apps/desktop/src/Notes.tsx) the card combines `snapshot.name` and `title`. [App.tsx](../../../apps/desktop/src/App.tsx) uses only the template name as the heading. The value called `title` in [notes.rs](../../../apps/desktop/src-tauri/src/notes.rs) comes from a job and labels the source. There is no independent saved note title.

Let a reader identify individual results such as `Основные принципы обучения нейронных сетей` without modifying the source, template, sibling notes or generated content. The card and open document must agree.

## Decisions and dependencies

- Give each completed note its own persistent title. Generate the initial value locally as `<template name> · <source title>` using the captured template and source label for that generation. Example: `Key takeaways · Lecture 12 — Neural Networks`. Use both combined and standalone creation paths. Pending or failed requests are not notes.
- Backfill existing results once using the historical components previously shown on their cards. Preserve duplicates, missing-source labels and long titles without truncating stored data. Do not recalculate on every load. Preserve a customized title across restarts, migrations, provider changes and later template or source renames.
- Use the independent title on cards, linked lists, the document heading and later search and Trash surfaces. Keep the current source link separate, with its last known label when unavailable. Keep prompt and generation metadata accessible. A missing source does not prevent renaming.
- Use [06's interaction pattern](06-rename-transcripts.md) on cards, linked cards and detail. Offer Rename through `…` and secondary click, plus double-click on the open title. Prefill an inline field. Show Save/Cancel. Enter saves once. Escape or Cancel restores the old title and focus. A failed save keeps the draft editable and shows an error.
- Require 1–255 user-perceived characters after trimming, single line, Unicode and emoji allowed, no uniqueness constraint. Validate in React and Rust. Preserve existing longer titles on open and cancellation. Do not edit the body, rename prompts, rename transcripts, regenerate content or call a provider.
- [08](08-library-pagination.md) supplies bounded lists. Update affected previews by ID even outside the current page. When [02](02-search-notes.md) exists, update matches immediately after a successful save.

## Prototype and review

Provide two working variants. Compare editing in the card title with editing in an expanded card header that separates title and source. Both must support detail editing, menus and keyboard cancellation. Use three similar results for one lecture, a missing source, a very long old title, Unicode, duplicate titles and a simulated write error.

Follow the [browser review procedure](README.md#prototype-review-before-implementation). Open the same note from Notes and from the transcript. Rename one result, inspect both views, cancel a second edit and trigger a failure. Compare title hierarchy and keyboard focus at both window sizes. Obtain approval before production changes.

## Acceptance scenarios

| Given | When | Then |
| --- | --- | --- |
| A pre-change library with combined, standalone and orphan notes | Upgrade and reopen twice | Every completed result has its old composed title and exactly the original body and snapshot |
| Two results sharing a source and prompt | Rename one from the linked list | Only the chosen note changes, including in its main list and heading |
| A manually named note | Rename the source and edit the template | Its title is unchanged, its source link is current and the historical prompt is unchanged |
| A missing source and no network | Rename with emoji and restart | New title persists, source remains unavailable and copying still works |
| A long legacy title | Cancel, then try blank, multiline and over-limit replacements | No data loss, validation explains errors and a 255-character replacement works |
| Two clicks on Save or a failed write | Retry after the failure | No duplicate note, partial update or invented success |
| A failed generation | Submit a new successful request | Only the successful result appears with an independent default title |

## Verification, cancellation and completion

Run old-library migration and rollback checks on copies of [SQLite storage](../../../apps/desktop/src-tauri/src/store.rs). Compare every original body, timestamp and snapshot. Exercise both generation paths with local fixtures. Test native reopening, keyboard focus, card overflow, saved-title consistency and absence of network traffic. Target warm p95 ≤ 200 ms per save.

- **Redesign** if readers mistake the editable title for the template or source.
- **Stop** if backfill would discard historical labels, overwrite custom titles or mutate output text.
- **Reject** if cancellation writes, sibling titles change, views disagree or a required scenario or benchmark fails.

Prepare one [transcription-notes](../../../openspec/specs/transcription-notes/spec.md) OpenSpec change. Describe the data transition, initialization timing and distinct title/source fields at the Tauri boundary. Complete [all five verification levels](README.md#evidence-required-for-each-change) and obtain explicit acceptance.
