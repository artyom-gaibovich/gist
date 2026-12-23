# Design

## Context

The [brief](../../../docs/intents/15-12-2026/07-render-markdown-notes.md) describes an older checkout. These are the conflicts found at `a173484` before choosing an approach.

| Current behavior or constraint | Consequence for 07 |
| --- | --- |
| [App.tsx](../../../apps/desktop/src/App.tsx) shares `Reading` between speech and notes. It renders a string, calls `writeText` and selects the entire reading node on failure. [App.css](../../../apps/desktop/src/App.css) also uses `.reading` for prompts and settings. | A global Markdown substitution would format speech and private metadata. Selecting rendered DOM would copy controls and lose literal source. |
| `DocumentReader` uses typed routes, a previous route, window scroll and focus restoration on detail load. Sidebar navigation replaces the route. | A raw pixel offset can drift as diagrams expand. Collection bookmarks in [Pagination.tsx](../../../apps/desktop/src/Pagination.tsx) belong to lists, including linked notes. |
| [Notes.tsx](../../../apps/desktop/src/Notes.tsx) prints `n.preview`. [collection.rs](../../../apps/desktop/src-tauri/src/collection.rs) reads 111 raw characters and truncates to 110 plus an ellipsis. Both lists use this summary. | Formatting may be cut mid-token before React sees it. Loading every body to fix a card would break [bounded paging](../../specs/desktop-workspace/spec.md#requirement-page-desktop-collections). |
| [notes.rs](../../../apps/desktop/src-tauri/src/notes.rs) reads `title` from the job name. The heading uses `snapshot.name`. Independent titles (05), live source labels (06) and Notes search (02) are absent. | Body headings cannot replace the title. Search needs a location contract that can be tested without adding search controls. |
| [package.json](../../../apps/desktop/package.json) has no renderer. [CSP](../../../apps/desktop/src-tauri/tauri.conf.json) limits resources to local assets and IPC. [Permissions](../../../apps/desktop/src-tauri/capabilities/default.json) list event subscriptions. [lib.rs](../../../apps/desktop/src-tauri/src/lib.rs) registers privileged commands but no external link opener. | Untrusted renderer output in the main webview could reach native actions. Browser clipboard and navigation behavior alone cannot establish Mac support. |
| [store.rs](../../../apps/desktop/src-tauri/src/store.rs) seeds templates only below v4. [prompts.rs](../../../apps/desktop/src-tauri/src/prompts.rs) permits edits and deletions. Saved requests contain their own snapshots. | Changing seeds alone misses installed libraries. Reseeding on open revives deletions. Adding instructions in the cloud adapter would change custom requests. |

## Goals / Non-Goals

Use one immutable answer to drive the [reading, copy and location contracts](specs/transcription-notes/spec.md). Keep first text independent of heavy rendering. The exact source is the persisted `notes.body`, including whitespace.

Preserve variant C, Whisper defaults, Keychain, explicit cloud consent, speech commit order and interrupted-request retry. Keep existing labels until 05/06 supply separate title and source fields. Do not infer either from H1. No new destination, title migration, query engine, document pagination or note writes during reading.

## Decisions

### Review the reader before choosing its layout

On 2026-12-23 the owner explicitly approved **[Reader 07 v1](../../../docs/prototypes/07-render-markdown-notes/README.md), variant C** for implementation. Use the compact reading column and the dismissible outline popover at both window sizes. No adjustments were requested. The review strip belongs to the prototype only. Preserve the desktop shell, source and metadata. Return material changes for review. Native acceptance remains separate.

### Keep the original string and derive one document model

Keep `note_detail(id)` as the on-demand read, with the original body available even if parsing fails. Use a shared, offset-aware Rust Markdown parser for local detail and excerpts, with table, task, strikethrough and math support. Evaluate a pull parser such as pulldown-cmark against the fixture corpus. For browser review, bundle the parsing core locally for the browser or serve it through a loopback-only fixture process. No production code is required for the prototype.

Return a typed block tree for detail, including source spans and literal content ranges. Parse off the UI thread after reading the row and releasing the database. Keep parser failure distinct from a missing document. React builds semantic elements from an allowlist. It never interprets model HTML. This avoids separate regex stripping rules for cards, copy and search.

- Give each block a stable key within the answer using its source start and type. Store half-open UTF-8 byte ranges against the original string. Convert at the UI boundary to UTF-16 offsets with a per-body index. Test CRLF, emoji, combining marks, Cyrillic and escaped punctuation.
- Emit readable text runs with output ranges, block keys and one or more original spans. Adjacent styled words remain contiguous. Separate paragraphs and rows with newlines and cells with tabs. Keep code punctuation, link labels and formula source. Omit syntax delimiters, link targets, badges, buttons, prompt and instruction fields. Record replacements such as decoded entities explicitly so a match can span multiple nodes.
- A fixture consumer for [02](../../../docs/intents/15-12-2026/02-search-notes.md) resolves a text range to Preview nodes and original Markdown spans. Map an expression to its whole rendered formula plus the matching source range. Reveal it without rewriting math or highlighting inside generated glyphs. Future normalization and ranking belong to 02.
- For both card lists, project only the selected page in Rust. Read a bounded prefix (initially 8,192 Unicode scalars per row plus a truncation flag), stop at 110 readable characters plus lookahead, and append an ellipsis only for omitted content. Discard incomplete trailing syntax at the prefix boundary. If no safe excerpt fits, show a neutral preview-unavailable label outside searchable text. Preserve existing counts, order, IDs, summary fields and transaction consistency. No body, tree or snapshot crosses list IPC. Defer a persisted index until search needs it.

### Keep reading position independent of layout

Scope styles and actions to a note reader. Keep metadata outside the selectable body. Use the current appearance tokens, a bounded line length, visible keyboard focus and labeled, focusable overflow regions with local horizontal scrolling. Retain native text selection. Sticky actions must leave room for content at 800 × 550. Escape dismisses menus or the outline popover and returns focus to the trigger.

Default to Preview on open. Keep a session bookmark per typed note ID with the first visible block, offset from the sticky bar and focused action. Save before leaving or switching modes. Resolve the same source span in the destination mode. Give repeated headings distinct outline labels using occurrence and hierarchy. Reserve space for pending blocks and compensate for size changes above the anchor until the user scrolls. A newer navigation or explicit return to top cancels pending restoration. Drop late results using note ID and render generation. Preserve list bookmarks and source/back routing independently.

### Bound local rendering

Parse literal inline and fenced code first. Only the explicit `mermaid` fence selects diagrams. Keep code content spans excluding fence lines and info strings, preserving tabs, spaces and original line endings. Highlight a fixed local grammar list for Python, Go, Rust, SQL, JSON and shell. Use plain monospace when unknown or over budget.

Recognize inline `\(…\)` and paired single dollars on one line with non-space inner edges, no digit immediately before the opener or after the closer, and no digit immediately after the opener. Thus `$x$` renders, `$5 and $10` stays literal and numeric-leading expressions can use parentheses with backslashes. Recognize display `\[…\]` and paired `$$` on their own lines. Match longer delimiters first. Escaped dollars and escaped backslashes stay literal. Unmatched delimiters remain text. Use a local math renderer with trust disabled, bounded expansion and no remote fonts.

Support a restricted Mermaid flowchart and sequence grammar with plain labels. Reject directives, callbacks, styles, HTML labels, links, images and unknown diagram kinds before layout. Prefer a worker-compatible local renderer for this subset. Accept only bounded geometry and text, validate coordinates and draw with trusted primitives. Never mount returned HTML or arbitrary SVG. Use the same structured-output rule for highlighting and math. A renderer needing main-window DOM privileges fails the prototype evaluation.

Proposed initial limits for review, measured on decoded input. Test immediately below, at and above each limit.

| Work | Initial bound | Fallback |
| --- | --- | --- |
| Structured parsing | 2 MiB per answer, 32 nesting levels, 20,000 nodes, 250 ms cooperative budget | Stop excessive subtrees and show their source. On document exhaustion show selectable source in chunks with both modes available. |
| Highlighting | 64 KiB per block, 200 ms | Plain literal code |
| Math | 8 KiB per expression, 500 expansions, 200 ms | Original delimited expression |
| Diagram | 16 KiB, 100 nodes or participants, 200 edges or messages, 1 s | Original diagram text |

Enforce byte limits before parsing and bound nesting during tokenization. Reject parsers that cannot limit work on pathological input. Schedule at most two heavy blocks concurrently, visible blocks first. Use dedicated, terminable local workers without Tauri bindings and with no fetches. Terminate on deadline or navigation. Keep text, source and actions usable while they run. Cap returned geometry and token counts before mounting. Measure first readable content separately from full layout.

### Restrict external effects

Treat raw HTML as inert text and images as alt text. Never create resource-bearing elements from note data. Bundle scripts, workers, fonts, styles and grammars locally. Keep existing CSP and event permissions. Review all candidate dependencies for offline behavior, transitive size, licenses and notices before adoption. Stop for review if isolation would have to change.

A trusted link control displays the destination and handles only deliberate pointer or keyboard activation. No live webview navigation, preload or automatic opening. Parse the absolute destination in the client and revalidate it in a dedicated main-window Rust command accepting only a URL. Require HTTP or HTTPS with a host. Reject credentials, controls, ambiguous whitespace, relative paths and other schemes. Pass only the validated URL to the macOS default browser through a native URL API. No generic shell, arbitrary opener or plugin-wide grant. Report failure in place. Observe IPC, launches and network independently in native tests.

### Build clipboard payloads from the requested representation

Use the original body for Markdown and the exact code slice for a block. Serialize plain text from readable runs with list markers, task state and code indentation. Generate a small escaped HTML subset for headings, lists, emphasis, tables and preformatted code from typed nodes. Include plain text in the same rich clipboard write. Use LaTeX source and preformatted Mermaid source for portability. Exclude active links, external assets, UI and metadata.

Try a user-initiated web clipboard write. Verify exact string round trips and both flavors on WKWebView. If native support is needed, limit the bridge to writing these two generated flavors to the Mac pasteboard, with no read or arbitrary type access. On denial, present a visible alert and selectable requested content with ⌘C, including a selectable rich fragment and a labeled plain fallback if formatting cannot be retained. Never claim success on failure.

## Migration Plan

1. Before modifying storage, freeze disposable v4 libraries and the three exact historical tuples from `store.rs`. Capture all rows and exercise baseline reopen and rollback. Include pre-notes v4 and older initialization paths.
2. Keep the existing v4 seed path. In the same `store::open` transaction before queue recovery, apply a one-time data migration to fresh seeds and installed templates. An additive v4-compatible table records the migration key and the IDs of changed factory tuples, including an empty list when none qualify. Repeated open must skip the rewrite even if a user later restores old wording.
3. For each of `summary`, `lecture` and `actions`, update only the body where ID, name and body all match the frozen factory tuple with binary equality. Append guidance to use Markdown when helpful, language-tagged fences for code and explicit inline or display math delimiters. Never insert a missing template. Commit the marker with the updates. Keep the default reference and all note and job rows untouched. Leave `Snapshot`, prompt editing, submission validation and provider assembly unchanged.
4. Inject failure between updates and before commit. Roll back marker and bodies together, then retry and compare with clean initialization. A prior v4 binary can still read the additive schema. For a corrective rollback restore only exact upgraded tuples recorded as changed by this migration, preserving subsequent edits and deletions. Never roll back later notes or replay requests.

## Risks / Trade-offs

- A prefix can end inside a construct. Compare excerpts with full projections on boundary fixtures and report unavailable excerpts. Do not expand list IPC to hide misses.
- Worker startup, fonts and a large tree can delay first paint. Load heavy modules independently and measure on native Apple Silicon. A missed budget requires review.
- Browser previews cannot establish clipboard fidelity, native isolation or system browser dispatch. Keep those results separate and block acceptance pending native evidence.
- An exact factory tuple cannot distinguish a manually restored original before the first upgrade. Follow the brief's exact-match rule and use the completion marker to protect later edits.
