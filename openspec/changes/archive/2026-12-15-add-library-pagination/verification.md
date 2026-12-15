# Library pagination verification

The approved numbered footer is used at both window sizes. It wraps to two lines at the minimum width. The desktop app retains its existing intake controls, Section and Order columns, and display-date formatting. The prototype uses a shorter intake, sample files, simplified columns and a review toolbar.

## Repeat the checks

Run these checks from the repository root.

```sh
openspec validate --all --strict
(cd apps/desktop && bun install --frozen-lockfile && bun run build)
cargo test --locked --lib --manifest-path apps/desktop/src-tauri/Cargo.toml
GIST_PLAYWRIGHT_PATH=/absolute/path/to/node_modules/playwright node apps/desktop/tests/library-pagination.cjs
python3 -B apps/desktop/tests/native-pagination.py /tmp/gist-pagination-review --case walkthrough --offline
python3 -B apps/desktop/tests/native-pagination.py /tmp/gist-pagination-review --case all
```

OpenSpec passed 7 of 7 items. The frozen Bun install and the desktop build passed. The Rust suite passed 20 tests and skipped 5 ignored tests. The full suite uses loopback for local mock servers. The ignored tests can access Keychain, YouTube, installed models or a live provider. The Chromium harness passed against the built React app at 1200 × 800 and 800 × 550 with mocked Tauri IPC and networking disabled.

For manual review, follow [local development](../../../../README.md#local-development) to prepare the helpers and run `bun run tauri dev` from `apps/desktop`. The native harness above launches the same application with a separate bundle identifier, a seeded SQLite library and a loopback server. It exercises `jobs-changed` after a synthetic job insert and restarts the isolated app process. The review avoids live media and credentials. The [prototype click-through](../../../../docs/prototypes/08-library-pagination/README.md#click-through-checklist) provides the matching walkthrough. Future selection, whole-library search and Trash steps are prototype fixtures.

1. With intake expanded in the minimum-size window, scroll the transcript rows and use **Go to page…**. Press Escape to cancel an invalid page entry, then repeat with a valid page. Check that the footer and headings remain reachable.
2. Open a row partway down a later page, return, visit Notes and return again. Verify page, scroll and focused row. Change size, then choose a course and verify the filtered list starts on page 1.
3. Open an output from Processing history, return to that job page and switch to **Active jobs**. Open a transcript with several linked notes and page those separately.
4. Choose different page sizes in Notes and Transcripts. Quit and reopen Gist. Verify both start on page 1 at their saved sizes.

## Native layout comparison

Compare page 37 at 25 rows in the approved prototype and the actual application. The macOS titlebar leaves a 1200 × 772 or 800 × 522 WebView inside the corresponding native window. Both native footers stay visible while the intake and result rows scroll independently. The app keeps the production navigation and metadata columns and gives the sidebar badge and course cells room at minimum width.

| Window | Approved prototype | Native WKWebView |
| --- | --- | --- |
| 800 × 550 | [Numbered prototype](../../../../docs/prototypes/08-library-pagination/screenshots/full-800x550-normal.png) | [Page 37](evidence/native-800x550.png) |
| 1200 × 800 | [Numbered prototype](../../../../docs/prototypes/08-library-pagination/screenshots/full-1200x800-normal.png) | [Page 37](evidence/native-1200x800.png) |

The visual captures use WKWebView's own snapshot API in a disposable copy of the development build. The capture hook was confined to the copy. Keyboard-only jump and cancellation were also exercised in the Chromium harness. Native automation checked dialog focus and functional navigation.

Both native runs passed the 1,248-record walkthrough and restarted with independent page sizes and page 1. The native process could reach only loopback during those runs. At 800 × 550 the footer ended at y=511 in the 522-pixel content area, and a full row remained visible with intake open. [800 × 550 run](evidence/native-walkthrough-800x550.json) · [1200 × 800 run](evidence/native-walkthrough-1200x800.json).

## Native page-switch baseline

All timings are milliseconds. Run on an Apple M3 Pro with 18 GB RAM, arm64, macOS 27.2.1 (26B131), in a Tauri development build serving the built React UI over loopback. The fixture generator uses fixed row indices and timestamps as its seed. It generates 120 course codes when the library is large enough, tied timestamps, duplicate names, English and Cyrillic speech, long recordings, linked and orphan notes, and standalone and combined jobs. The largest transcript contains 159,360 UTF-8 bytes before joining segments. The largest note contains 16,599 UTF-8 bytes.

The independent series use 10 rows per page, three warm-up transitions and 15 measured transitions per position. Timing starts at page-entry submission and ends when the new range and rows have committed and the frame callback or its fallback observes them. Cold first rows measure from navigation start to the first usable rows. RSS is the peak sampled RSS of the native Gist process. The separately hosted WebContent process is outside that measurement.

| Library | SQLite size | Cold first rows | Peak Gist RSS | Transcripts p95 first / middle / last | Notes p95 first / middle / last |
| --- | ---: | ---: | ---: | --- | --- |
| Small · 50 / 100 | 1.18 MB | 232 | 120 MiB | 104 / 33 / 33 | 34 / 33 / 33 |
| Medium · 500 / 1,000 | 12.69 MB | 601 | 115 MiB | 34 / 36 / 34 | 34 / 33 / 34 |
| Large · 5,000 / 10,000 | 126.85 MB | 349 | 126 MiB | 102 / 2,187 / 50 | 50 / 67 / 68 |
| Large repeat | 126.85 MB | 327 | 120 MiB | 34 / 50 / 34 | 67 / 2,000 / 150 |

With 15 samples, the nearest-rank p95 is the slowest sample. Both Large runs contain roughly two-second outliers, in different collections. The cause was not isolated. A Medium attempt timed out in the native harness and the completed repeat is shown above. There is no agreed page-switch threshold. [Small samples](evidence/native-small.json) · [Medium samples](evidence/native-medium.json) · [Large samples](evidence/native-large.json) · [Large repeat](evidence/native-large-repeat.json).

Ten transcript rows returned 1,128–1,176 JSON bytes across the sampled positions. Ten note rows returned 3,370–3,479 bytes. The harness counted rendered rows and checked that collection responses had no full text, note bodies or snapshots. SQLite's inspected transcript plan scans metadata and uses the jobs primary-key index plus a temporary B-tree for the stable order. The linked-note plan uses the existing record index plus a temporary B-tree for its order. Client state held the visible page and current reader rather than entire collections.

The owner confirmed final acceptance on 2026-12-15 and requested closure, specification sync and a local macOS build.
