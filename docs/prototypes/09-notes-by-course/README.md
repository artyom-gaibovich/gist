# Notes by course · Prototype v1

Open [index.html](index.html) directly in Chrome on macOS. From the repository root use

```sh
open -a "Google Chrome" docs/prototypes/09-notes-by-course/index.html
```

All files are local. No server, Tauri, account, media, storage or provider connection is used. **Reset** rebuilds the selected scenario and discards all edits and mock requests. Choose **Compare tables** to return to the initial library. Use ← / → outside fields or the bottom switch to compare [A](index.html?variant=A) and [B](index.html?variant=B) on the same state. **Simulate** arms one lookup or a source loss and shows the request count.

## Seed 09-v1

[fixtures.js](fixtures.js) creates 50 transcripts, 52 completed notes and zero requests. T001 is both a transcript and a combined note. N006, N009, N012, N049 and N050 are separate notes linked to the same transcript. The first page begins with N050, N049 and T001. Counts below start from a reset. Timestamps tie in groups. IDs break ties in the same direction.

| Scenario | Setup and expected result |
| --- | --- |
| 09.1 | From page 3 choose CS101 and MATH204 in the toolbar, then Oldest first. Expect 34 notes in pages of 10, 10, 10 and 4. In order, N002 N003 N005 N006 N008 N009 N011 N012 N014 N015 / N017 N018 N020 N021 N023 N024 N026 N027 N029 N030 / N032 N033 N035 N036 N038 N039 N041 N042 N044 N045 / N047 T001 N049 N050. BIO210 has 16 separate results. |
| 09.2 | ART105 starts with 0 notes. New note offers T004 through T032 in steps of 4. T008 has no speech. Create from T004 for J001, 1 in ART105 and 53 overall. Transcripts retains BIO210, page 2 of 2, oldest first and a draft. |
| 09.3 | In CS101 search for Лекция 1. Only T039 of 14 sources matches. MATH204 has T040 with the same name. Both are on page 2 of 2 in All courses. One simulated submission gives J001 from T039, 19 in CS101, 16 in MATH204 and 53 overall. |
| 09.4 | T001 starts selected. Remove CS101 from the composer to leave MATH204. Expect 14 choices, no selected ID, no requests and a disabled Create note. Cancel returns to 11–20 of 34 with New note focused. |
| 09.5 | Open N029 from 11–20 of 34, then return. Expect the same focused ID, range, scroll, two courses and oldest order. |
| 09.6 | Oldest first shows N000 (HIST110, retained) and N099 (unknown, despite title) among 52. HIST110 alone contains N000 and zero sources. Both details retain their text. |
| 09.7 | Switch from delayed CS101 to MATH204 within 3 s. Expect 1–10 of 16, starting N047. For late errors arm Simulate before choosing CS101. Repeat inside New note and expect 14 MATH204 sources, starting T002. Failed request retries 11–16 of 16. |

## Review

[Compare the screenshots side by side](compare.html) or open the [overview](screenshots/overview.png). Use **Transcripts and A** or **Transcripts and B** for the reference. Choose a viewport and state. Select an image for its original size.

| Layout | Strength | Cost |
| --- | --- | --- |
| A · Source column | Aligns lecture names vertically and matches the density of Transcripts. Seven full rows fit at 800 × 550. | At that size the first template and second title are truncated. |
| B · Source under title | Keeps the lecture label next to the note while leaving more space for templates. All three top titles and templates are readable at 800 × 550. | Five full rows fit at the smaller size and nine at 1200 × 800. |

**I recommend B.** The extra line makes it easier to tell which notes share a lecture and which template each used. Both variants shorten very long fields. Tab to a title or hover over its row to see the full fields and a plain excerpt. Escape dismisses the preview. The review strip reserves 49 pixels of the viewport at the two tested sizes.

1. Choose **09.3 · Duplicate titles**. Open **New note** and search for `Лекция 1`. Verify CS101 and T039. Cancel.
2. Choose **Compare tables**. Find **Graph search quiz** and **Traversal study guide**. Identify their shared lecture and different templates. Switch layouts and repeat.
3. Choose **ART105** in the sidebar. Use **New note**, choose **Light and shadow** (T004) and check the course without selecting it again. Click **Create note**, then **Back to Notes**. Expect one result.

Please choose A or B, describe a combination or request revisions or rejection. Report any confusion between note and source, or any repeated course selection, before approval.

## Browser evidence · 2026-12-23

Offline Chromium 159.0.8154.6 loaded the local entry file. [check.cjs](check.cjs) passed four walkthroughs of 09.1–09.7, including keyboard navigation, toolbar and page jump without a sidebar, stale replies, failure recovery, cancellation and synthetic source loss. No non-file requests or uncaught page errors were observed. On the first run B at 800 × 550 lost 43 pixels on return. The mock now installs the pager before restoring scroll. The rerun matched the focused ID and scroll offset in all four cases.

The 48 appearance checks cover Notes, Transcripts and New note at each size and layout. The harness checks horizontal overflow, toolbar and pager bounds, and the keyboard focus outline on the first note. Each cell below lists the passing accents. The captures use Midnight with Blue for normal and focus, Graphite with Lavender for the last page, Plum with Amber for failure, and Midnight with Pink for first-note creation.

| Layout and viewport | Midnight | Graphite | Plum | Captures |
| --- | --- | --- | --- | --- |
| A · 1200x800 | Blue, Lavender, Pink, Amber | Blue, Lavender, Pink, Amber | Blue, Lavender, Pink, Amber | [Normal](screenshots/A-1200x800-normal.png) · [Transcripts](screenshots/A-1200x800-transcripts.png) · [Focus](screenshots/A-1200x800-focus.png) · [Boundary](screenshots/A-1200x800-boundary.png) · [Failure](screenshots/A-1200x800-failure.png) · [Empty](screenshots/A-1200x800-empty.png) · [Composer](screenshots/A-1200x800-composer.png) |
| A · 800x550 | Blue, Lavender, Pink, Amber | Blue, Lavender, Pink, Amber | Blue, Lavender, Pink, Amber | [Normal](screenshots/A-800x550-normal.png) · [Transcripts](screenshots/A-800x550-transcripts.png) · [Focus](screenshots/A-800x550-focus.png) · [Boundary](screenshots/A-800x550-boundary.png) · [Failure](screenshots/A-800x550-failure.png) · [Empty](screenshots/A-800x550-empty.png) · [Composer](screenshots/A-800x550-composer.png) |
| B · 1200x800 | Blue, Lavender, Pink, Amber | Blue, Lavender, Pink, Amber | Blue, Lavender, Pink, Amber | [Normal](screenshots/B-1200x800-normal.png) · [Transcripts](screenshots/B-1200x800-transcripts.png) · [Focus](screenshots/B-1200x800-focus.png) · [Boundary](screenshots/B-1200x800-boundary.png) · [Failure](screenshots/B-1200x800-failure.png) · [Empty](screenshots/B-1200x800-empty.png) · [Composer](screenshots/B-1200x800-composer.png) |
| B · 800x550 | Blue, Lavender, Pink, Amber | Blue, Lavender, Pink, Amber | Blue, Lavender, Pink, Amber | [Normal](screenshots/B-800x550-normal.png) · [Transcripts](screenshots/B-800x550-transcripts.png) · [Focus](screenshots/B-800x550-focus.png) · [Boundary](screenshots/B-800x550-boundary.png) · [Failure](screenshots/B-800x550-failure.png) · [Empty](screenshots/B-800x550-empty.png) · [Composer](screenshots/B-800x550-composer.png) |

To reproduce the walkthroughs and refresh the individual captures, use an existing Playwright installation with its matching Chromium headless shell.

```sh
GIST_PLAYWRIGHT_PATH=/absolute/path/to/node_modules/playwright node docs/prototypes/09-notes-by-course/check.cjs
```

This prototype uses an in-memory library, a simplified inline draft, preformatted sample notes and immediate mock completion. The visible source list replaces a collapsed picker for comparison in both variants. The Transcripts reference shares the desktop styles and uses synthetic data. The review covers browser interaction only. The native reader, persistence, SQL queries, queue, provider behavior and performance remain unverified. No approval or final acceptance is implied.
