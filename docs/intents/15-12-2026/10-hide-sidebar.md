# 10 · Hide the sidebar

## Problem and outcome

The left navigation in [App.tsx](../../../apps/desktop/src/App.tsx) takes up space even when a reader is focused on a long Markdown note or comparing rows in a narrow window. Let the reader give that space to the current page and bring navigation back in one action.

## Decisions and dependencies

- Provide a visible toggle outside the area that disappears. Use the accessible names Hide sidebar and Show sidebar, expose the expanded state and support keyboard activation. Keep the control in a predictable position in both states.
- Hide the whole sidebar and let the main area use the released width. Restore the original layout on demand. Keep native window controls, page actions and table pagination reachable at both supported sizes.
- Start with the sidebar visible for new users. Remember the choice locally across navigation and restarts. A missing or unreadable preference falls back to visible. Resizing the window must not override a deliberate choice.
- Treat the toggle as a layout change. Keep the current route, open document, reading mode and visible passage, even when text wraps differently. Preserve table filters, sort, page and selection, as well as unfinished intake and note drafts.
- Keep course controls in Transcripts and [Notes](09-notes-by-course.md) available while the sidebar is hidden. Keep active recording status and a way to reach recording controls visible. Surface actionable errors even if their usual location is in the sidebar.
- Keep focus on the toggle after activation. Hidden navigation must leave the tab order and accessibility tree. Restoring it must make all destinations and course shortcuts available again.

## Prototype and review

Compare a stable toggle beside the page heading with a toggle in a persistent window toolbar. Show both expanded and hidden states for the Notes table, a long Markdown note, Transcripts and a draft in New note.

Follow the [browser review procedure](README.md#prototype-review-before-implementation). At both window sizes, hide the sidebar, change a course filter, open a note, restore navigation and return to the same row. Check whether a first-time user can find Show sidebar without a hint. Obtain approval before production changes.

## Acceptance scenarios

| Given | When | Then |
| --- | --- | --- |
| A fresh profile at 800 × 550 | Hide the sidebar | The table gains width, the sidebar leaves no empty strip and Show sidebar remains visible |
| A reader is halfway through a long note | Hide and restore the sidebar | The same passage stays in view and the reading mode is unchanged |
| Notes is filtered on a later page | Hide the sidebar, then change courses | Hiding preserves the page and filters. The toolbar still filters the full collection |
| A partially completed New note form | Toggle twice | The chosen transcript, course and prompt draft survive and no request starts |
| A keyboard user activates Hide sidebar | Tab through the page, then restore navigation | Focus stays visible, skips hidden controls and can reach the restored navigation |
| The sidebar is hidden | Switch pages, resize and reopen the app | The hidden preference persists and the toggle remains reachable |
| A recording is active or a queue error occurs | Hide the sidebar | The recording remains apparent and the user can reach the relevant controls or recovery action |

## Verification, cancellation and completion

Check keyboard and VoiceOver behavior in a native macOS window. Test both sizes, interrupted preference writes and restart with an isolated profile. Compare the same content before and after toggling. Verify that changing visibility alone starts no work and discards no drafts.

- **Redesign** if a reader cannot discover how to restore navigation.
- **Stop** if toggling interrupts recording, submits a form or loses unsaved input.
- **Reject** if hidden controls take focus, content remains clipped or toggling resets the current view.

Prepare one [desktop-workspace](../../../openspec/specs/desktop-workspace/spec.md) OpenSpec change. Complete [all five verification levels](README.md#evidence-required-for-each-change) and obtain explicit acceptance.
