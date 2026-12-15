# Library pagination prototype

Open [index.html](index.html) directly in a browser. From the repository root on macOS, run this command.

```sh
open -a "Google Chrome" docs/prototypes/08-library-pagination/index.html
```

The browser checks load this same file directly. No server, credentials or application installation is required. Set the **page viewport** to 1200 × 800 or 800 × 550 for comparison. Browser toolbars can make the viewport smaller than the outer window.

## What to compare

| Variant | Jump to page 37 | At 800 × 550 |
| --- | --- | --- |
| **A · Numbered** | Open **Go to page…**, enter 37 and press Enter. Nearby pages and the ends of the range are visible as buttons. | The footer uses two lines and keeps both numbered navigation and the jump dialog. |
| **B · Direct entry** | Focus the page value, replace it with 37 and press Enter or **Go**. | The footer fits on one line and leaves more space for rows with the intake expanded. |

Recommendation for review is **A at wider widths and B at the minimum width**. The wider view has room for nearby pages and the range ends. The compact view gives frequent jumps a permanent entry point and preserves more room for rows. Both variants keep the range, page size and previous/next controls visible while rows scroll.

## Click-through checklist

1. In **1,248 transcripts**, expand the intake and scroll inside it. Scroll the transcript rows independently. Use Tab and Enter to reach page 37 in each variant at both window sizes. Verify the range changes to 901–925 of 1,248. Enter an invalid page and press Escape to keep that page and its scroll position.
2. Reset, jump to page 7 and scroll partway down. Open a row, go back, switch to Notes and return to Transcripts. Check the same page, row and position. Reset to the top of page 7 and change 25 to 50. Item `R0151` should remain in view on page 4. Choose a course and check that its results start on page 1.
3. Use **51 rows · boundary** and open page 3 at 25 rows. Choose **Simulate → Remove last matching row** and check page 2. Choose **Empty this collection** and check the empty state. In **Delayed page 2**, request page 2 and then quickly page 3. The older response should leave page 3 and its total in place. Use **Fetch failure → Retry** to recover a failed request.
4. Open the first transcript and scroll down to its 12 linked notes. Page through 5, 5 and 2 notes. Open a note on the last page and return. While reading, choose **Simulate → New job and transcript** and check that the reader stays in place. In Processing, inspect **Active jobs** and try the transcript and note links on page 13. In Notes, choose **New note** and search for `Optimization lecture` to find source `R0151` from outside the first transcript page.
5. In **Future · Search**, search for `Gradient descent` and press ⌘A with list focus. Expand selection to all matches, then cancel **Move to Trash**. Change the query and verify selection clears. Repeat page and whole-set selection in **Future · Trash**. Press ⌘A in the search field and check native text selection.
6. Save 25 rows in Notes and 10 in Transcripts, then choose **Simulate → Restart session**. Both sections start on page 1 with their respective sizes. **Reset** resets the current fixture and all sizes.

## Browser evidence

The Playwright run on macOS with Chrome 159.0.8154.59 passed both walkthroughs and all 48 layout and appearance combinations. Both variants reached page 37 by keyboard at both window sizes. The walkthrough also exercised both return paths from page 7, off-page outputs, linked notes, empty and error states, stale responses, cancellation and simulated restart. The run made no requests outside the local files.

| Variant and viewport | Normal, page 37 | Boundary, final row | Fetch failure |
| --- | --- | --- | --- |
| A · 1200 × 800 | [Normal](screenshots/full-1200x800-normal.png) | [Boundary](screenshots/full-1200x800-boundary.png) | [Failure](screenshots/full-1200x800-failure.png) |
| A · 800 × 550 | [Normal](screenshots/full-800x550-normal.png) | [Boundary](screenshots/full-800x550-boundary.png) | [Failure](screenshots/full-800x550-failure.png) |
| B · 1200 × 800 | [Normal](screenshots/compact-1200x800-normal.png) | [Boundary](screenshots/compact-1200x800-boundary.png) | [Failure](screenshots/compact-1200x800-failure.png) |
| B · 800 × 550 | [Normal](screenshots/compact-800x550-normal.png) | [Boundary](screenshots/compact-800x550-boundary.png) | [Failure](screenshots/compact-800x550-failure.png) |

The browser harness runs the following matrix and records each tested combination. Normal screenshots use Midnight and Blue, boundary screenshots use Graphite and Lavender, and failure screenshots use Plum and Amber.

| Variant and viewport | Midnight | Graphite | Plum |
| --- | --- | --- | --- |
| A · 1200 × 800 | Blue, Lavender, Pink, Amber | Blue, Lavender, Pink, Amber | Blue, Lavender, Pink, Amber |
| A · 800 × 550 | Blue, Lavender, Pink, Amber | Blue, Lavender, Pink, Amber | Blue, Lavender, Pink, Amber |
| B · 1200 × 800 | Blue, Lavender, Pink, Amber | Blue, Lavender, Pink, Amber | Blue, Lavender, Pink, Amber |
| B · 800 × 550 | Blue, Lavender, Pink, Amber | Blue, Lavender, Pink, Amber | Blue, Lavender, Pink, Amber |

To rerun the browser checks, point to an existing Playwright installation and Chrome binary. The harness overwrites the screenshots.

```sh
env GIST_PLAYWRIGHT_PATH=/absolute/path/to/node_modules/playwright 'GIST_CHROME_PATH=/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' node docs/prototypes/08-library-pagination/check.cjs
```

The mock uses synthetic titles, timestamps, text and relationships, plus in-memory request delays and mutations. **Restart session** exercises the navigation and size rules while the page remains loaded. A browser reload resets the fixture. Production storage, recording, generation, native WKWebView behavior and performance are covered by later tasks.
