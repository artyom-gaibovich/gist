# Gist reader 07 · Prototype v1

[Open the reader](http://127.0.0.1:17007/) · [Compare the screenshots](http://127.0.0.1:17007/review.html) · [Test matrix](matrix.csv)

## Run locally

The entry page is [index.html](index.html). Workers require the loopback server. From the repository root run the following commands. The first install requires package access or a populated Bun cache. The build and review work with the network disconnected after setup.

```sh
cd docs/prototypes/07-render-markdown-notes
export PATH="$HOME/.bun/bin:$PATH"
bun install --frozen-lockfile --ignore-scripts
bun start
```

Open <http://127.0.0.1:17007/> in Chrome. Stop the foreground server with Control-C. The [capture gallery](review.html) also opens directly from disk. For comparison set the browser **viewport** to 1200 × 800 or 800 × 550. The upper strip is a review tool. It holds A/B/C, the fixture, appearance, simulations and Reset.

## Choose a reading layout

| Layout | Navigation and type | Code and equations | Trade-off |
| --- | --- | --- | --- |
| A | Two-column index expands above a centered 680 px column. 19 px Georgia, 1.75 line height. | Accent rule on listings, centered equations without a panel. | Fewer words per screen. The expanded index takes vertical space. |
| B | Side index tracks the current heading. 17 px system sans, 1.65 line height, up to 720 px. | Dark listings, equations on a separate tinted surface. | Easy to move between experiments. The side index leaves less width for a diagram at 800 px. |
| C | Dismissible popover. 16 px system sans, 1.5 line height, up to 845 px. | Compact listings, short equation margins and a vertical rule. | The most text per screen. The open outline covers text until dismissed. |

**Recommendation for owner review** — B at 940 px and wider, C below 940 px. Compare them separately in v1. The wide layout keeps section context visible while the compact one fits the four-stage diagram at the minimum size. The threshold is a proposal. On 2026-12-23 the owner selected C for both sizes.

1. Open **Long academic lecture** with **Slow diagrams**. Try A, B and C. Use **Outline**, arrow keys and Enter to reach **Worked examples (2)**. Switch notes, return, wait for the diagrams and check the same passage. Use **↑ Top**. Check the reading pace and whether you can find the source and copy actions.
2. In **Programming lecture** toggle **Preview** and **Markdown** twice. Compare **Copy code** with each **Copy** option. Use **Inspect** or **Note details → Inspect last copy** to see the simulated clipboard payload. For rich copy this includes escaped HTML source and a plain alternative.
3. In **Mathematics lecture** inspect currency, fractions and the system of equations. In **Architecture notes** check both diagrams and the invalid block. Try **Worker error**, then **Normal**.
4. In **Very long lines** focus the table, code and equations. Use the horizontal arrow keys or a trackpad. Reach **Final cell**. Check that the top actions stay pinned.
5. In **Meeting summary** use Tab and Enter on a link. Try **Launch error**. Inspect **Unsafe content** for inert text, **Plain text** for blank lines and unavailable source, and **Mixed language** for wrapping.
6. In **Broken Markdown** check the literal tail. Try **Parse error** and **Copy denied** on a structured note. Dismiss the manual selection with Escape. Reset clears the simulated clipboard, launch log and reading positions and restores B.

The owner’s decision is recorded in the [change design](../../../openspec/changes/render-markdown-notes/design.md) with version, date and adjustments.

## Synthetic data

[fixtures.js](fixtures.js) exports one shared list of bodies. Seed 71223 drives the deterministic integer sequence in `lecture()`. It generates eight chapters, six experiments per chapter and repeated headings. The other nine bodies use fixed literals and repeat counts. Counts include line endings, combining marks, tabs and trailing spaces. The ten UTF-8 bodies total 33,881 bytes in memory. No database or media files are involved.

| # | Fixture | Unicode scalars | UTF-8 bytes |
| --- | --- | ---: | ---: |
| 1 | Programming lecture | 1,191 | 1,191 |
| 2 | Mathematics lecture | 405 | 405 |
| 3 | Architecture notes | 519 | 519 |
| 4 | Meeting summary | 501 | 501 |
| 5 | Long academic lecture | 19,428 | 19,430 |
| 6 | Mixed language | 735 | 1,359 |
| 7 | Broken Markdown | 205 | 205 |
| 8 | Plain text | 106 | 108 |
| 9 | Unsafe content | 389 | 391 |
| 10 | Very long lines | 9,772 | 9,772 |

## Browser evidence

On 23 December 2026 on an Apple M3 Pro with 18 GiB of RAM, macOS 27.2.1, Bun 1.4.5 and Playwright 1.65.1 with Chromium 159.0.8154.6, `node check.mjs` passed 720 layout and color checks. Each of the six viewport/layout pairs ran all ten fixtures with Midnight, Graphite and Plum, each with Blue, Lavender, Pink and Amber. [matrix.csv](matrix.csv) records the cases. The lowest tested color pair was 6.51:1. The script compares selected theme and syntax foreground/background tokens. It does not evaluate every rendered pixel.

The interaction pass ran once per fixture and viewport/layout pair. It verified exact Markdown against the generator, fenced code slices, rich and plain alternatives, heading targets where available, inert content, pinned controls, bottom reachability and keyboard focus. Separate exercises covered late diagrams, note return, horizontal scrolling, link simulation, dismissal and denial for all four copy paths. No requests outside the four allowed loopback resources or page errors were observed. During development, the B grid expanded to the intrinsic width of an oversized equation. Constraining the grid column fixed the window overflow before the passing run.

| Layout | First page | Last table cell | Denied copy | Pending diagram | Outline |
| --- | --- | --- | --- | --- | --- |
| A · 1200 × 800 | [normal](screenshots/A-1200x800-normal.png) | [boundary](screenshots/A-1200x800-boundary.png) | [failure](screenshots/A-1200x800-failure.png) | [pending](screenshots/A-1200x800-pending.png) | [outline](screenshots/A-1200x800-outline.png) |
| A · 800 × 550 | [normal](screenshots/A-800x550-normal.png) | [boundary](screenshots/A-800x550-boundary.png) | [failure](screenshots/A-800x550-failure.png) | [pending](screenshots/A-800x550-pending.png) | [outline](screenshots/A-800x550-outline.png) |
| B · 1200 × 800 | [normal](screenshots/B-1200x800-normal.png) | [boundary](screenshots/B-1200x800-boundary.png) | [failure](screenshots/B-1200x800-failure.png) | [pending](screenshots/B-1200x800-pending.png) | [outline](screenshots/B-1200x800-outline.png) |
| B · 800 × 550 | [normal](screenshots/B-800x550-normal.png) | [boundary](screenshots/B-800x550-boundary.png) | [failure](screenshots/B-800x550-failure.png) | [pending](screenshots/B-800x550-pending.png) | [outline](screenshots/B-800x550-outline.png) |
| C · 1200 × 800 | [normal](screenshots/C-1200x800-normal.png) | [boundary](screenshots/C-1200x800-boundary.png) | [failure](screenshots/C-1200x800-failure.png) | [pending](screenshots/C-1200x800-pending.png) | [outline](screenshots/C-1200x800-outline.png) |
| C · 800 × 550 | [normal](screenshots/C-800x550-normal.png) | [boundary](screenshots/C-800x550-boundary.png) | [failure](screenshots/C-800x550-failure.png) | [pending](screenshots/C-800x550-pending.png) | [outline](screenshots/C-800x550-outline.png) |

### Repeat the tests

With the server running, use another terminal in the prototype directory. The checks require Node and the Playwright Chromium binary. Run `bunx playwright install chromium` once if the matching browser is missing. The first command below overwrites matrix.csv and the screenshots. The second runs six parallel 20-minute reading sessions, writing local traces and captures under `lecture/`.

```sh
node check.mjs
node lecture.mjs
```

## Local renderers and limits

The [lockfile](bun.lock) pins the review dependencies. The [notices](NOTICES.txt) cover the code included in the two minified bundles. Sizes from Bun's `--metafile` report include transitive modules. Shared modules can occur in both files.

| Component | License | Minified bytes in the bundle |
| --- | --- | ---: |
| markdown-it 15.2.0 | MIT | 55,329 |
| KaTeX 0.19.1 | MIT | 275,023 |
| Highlight.js 11.13.0 with six grammars | BSD-3-Clause | 41,031 |
| htmlparser2 12.0.0 | MIT | 26,561 |
| Complete app.js including fixtures and parser dependencies | See notices | 129,059 |
| Complete worker.js including rendering dependencies | See notices | 378,492 |

The two bundles, stylesheet and entry page total 518,106 bytes. No external fonts or CDNs are used. The remaining bundled packages are mdurl, uc.micro, punycode.js and linkify-it (MIT), entities, domelementtype and domhandler (BSD-2-Clause). Playwright and Playwright Core (Apache-2.0) run tests only. CLI and unused dependency code stays out of the web bundles.

- The loopback server exposes an explicit file list. Its policy disables connections and limits script and worker loading to the same origin. The review runs with fixed fixtures and no Tauri bindings. Never supply arbitrary personal notes to this prototype.
- The parser consumes fixed strings on the main thread with HTML disabled, a 2 MiB input cap and nesting capped at 32. The browser builds elements from tokens. Images become text. Buttons simulate valid HTTP(S) launches in memory.
- Two local workers process code, math and diagrams. The input caps are 64, 8 and 16 KiB respectively, with 200 ms for code and math and 1 s for a diagram. The optional five-second queue delay is separate. KaTeX uses MathML with trust disabled and at most 500 expansions. The worker projects generated output to a small tag and attribute vocabulary. System math fonts affect glyphs. Highlight.js handles Python, Go, Rust, SQL, JSON and shell.
- An in-tree Mermaid subset interprets linear `flowchart LR` edges and simple `sequenceDiagram` messages. It sends node and edge data to a fixed drawing routine. It accepts up to 100 names and 200 edges. Unsupported input stays literal. No Mermaid runtime or SVG from the note is mounted.
- Copy uses an in-memory object. Formulas and diagrams use source in portable copies. Native clipboard behavior, Pages, system browser dispatch, IPC, Rust offsets, migrations, production work limits, WKWebView and the Apple Silicon latency target remain unverified. Session restoration uses the nearest block in the fixture. The review does not change any app dependencies, storage or production capabilities.


## Sustained browser review

The [20-minute trace](lecture-review.json) covers all six layout and viewport pairs in parallel. Each session advanced from the first line to the conclusion in 120 steps, taking one sample every ten seconds. All 726 observations had visible text, pinned controls and zero horizontal page overflow. The last line remained reachable in all six sessions. At the same height C showed more of the preceding exercise than A. B needed a local horizontal scroll for the last diagram node at minimum width. The run started before the oversized-equation grid fix. The final matrix rechecked all six long-lecture layouts with that fix. This was an automated traversal with visual inspection of sampled screens. Personal reading comfort remains an owner judgment.
