# 06 · Rename transcripts

## Problem and outcome

A name like `video_001.mp4` gives little help when revisiting a lecture. Today [media.rs](../../../apps/desktop/src-tauri/src/media.rs) derives names from files, recordings or YouTube. [store.rs](../../../apps/desktop/src-tauri/src/store.rs) reads the name from the job. [App.tsx](../../../apps/desktop/src/App.tsx) displays it in the table and detail. There is no desktop rename command.

Let the owner give any saved transcript a recognizable display title offline. A change must follow the transcript wherever it is referenced while the original file, speech, note titles and generation history stay intact.

## Decisions and constraints

- Offer Rename from `…` and secondary click in the row and detail. Double-clicking the detail heading also starts editing. Use a single-line inline field prefilled with the exact title. Show Save and Cancel. Enter commits once, Escape or Cancel discards. Return focus to the origin. Do not silently commit a draft on blur.
- Trim surrounding whitespace, require 1–255 user-perceived characters, allow Unicode, emoji and duplicates, reject embedded line breaks. Validate in the UI and Rust. Keep the existing value on failure, explain why and allow retry without losing the draft. Preserve legacy overlength titles until explicitly replaced. Test composed emoji consistently on both sides.
- Update the library, detail, source picker, current source references in Processing and every linked note by stable ID, including off-page results. Preserve creation time, original job metadata, file path, course, tags, language, ordering by date and note snapshots. Do not rename files, change speech or submit a cloud request.
- A note's title stays fixed even when it originally contained the old source name. Its source link follows the current transcript title. When permanent removal exists, keep the last known source label on surviving notes. Missing links never point to a different transcript with the same name.
- Integrate with [08 pagination](08-library-pagination.md). Keep page and focus unless the current search no longer matches. Recompute affected results and totals after commit. If the record disappears during editing, refuse the stale save without recreating it.

## Storage risk and dependencies

[notes.rs](../../../apps/desktop/src-tauri/src/notes.rs) copies the original job name for standalone generation. A combined result shares the transcript job. Editing `jobs.name` alone would make the two paths diverge. Design a consistent live source label and stable note title before [05](05-rename-notes.md). Preserve enough original metadata for 05 to backfill old titles even after an intervening rename. Do not rely on every transcript being loaded. [04](04-delete-transcripts.md) owns source disposal.

## Prototype and how to review

Create two interactive alternatives for list and detail editing. Compare explicit inline Save/Cancel beside the field with compact inline controls and keyboard hints. Include a file, microphone capture, YouTube title, duplicate names, an overlength legacy name, linked notes of both creation types and a simulated save failure. Provide a reset and the [local review package](README.md#prototype-review-before-implementation).

Open the page locally, edit from the row, cancel, edit again in detail and save. Inspect the same source through New note and two linked notes. Repeat at 800 × 550 using only the keyboard. Compare discoverability, accidental row activation and layout shifts. Wait for design approval.

## Acceptance scenarios

| Given | When | Then |
| --- | --- | --- |
| `video_001.mp4` and five notes from both generation paths | Save `  Лекция 12. Машинное обучение  ` | All five source labels show the trimmed new title and all five note titles and bodies are unchanged |
| Two transcripts with the same title | Rename the second from page 2 and reopen offline | Only that ID changes, the date and media file remain intact |
| A valid draft | Press Escape, then reopen the editor | The original is shown and no write occurred |
| Whitespace, multiline input or 256 characters | Attempt Save from UI or command | Clear error and no write, while 255 characters and emoji succeed |
| Slow save plus a jobs refresh | Press Enter twice | One committed change and no reversion to stale data |
| An unavailable row or failed write | Save | No false success, no replacement record and unrelated data remains intact |

## Verification, cancellation and completion

Compare storage before and after migration, including original titles, segments, note snapshots and restart. Test Rust validation, duplicate IDs across entity types, live joins and atomic saves. Automate menus, focus, errors and cancellation. Check both window sizes on Mac, native file identity and offline persistence. Success requires all scenarios and warm p95 ≤ 200 ms to visible saved state.

- **Redesign** if reviewers cannot tell the transcript title from a file rename or note rename.
- **Stop** on any file mutation, snapshot rewrite or unsafe upgrade.
- **Reject** if any linked surface uses stale labels, editing triggers navigation, Cancel writes, or timing or evidence is missing.

Prepare one OpenSpec change for [desktop-workspace](../../../openspec/specs/desktop-workspace/spec.md) and source labels in [transcription-notes](../../../openspec/specs/transcription-notes/spec.md). Specify title ownership and migration sequencing. Follow the [shared acceptance process](README.md#evidence-required-for-each-change) through owner sign-off.
