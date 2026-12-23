# 02 · Search notes

## Problem and outcome

The [Notes list](../../../apps/desktop/src/Notes.tsx) shows every saved result with a raw prefix. A user may remember a line of code, a formula or a conclusion near the end of a lecture summary. They should find that note locally, distinguish it from other results for the same recording and read the matched passage in context.

Reuse [08 pagination](08-library-pagination.md), [05 independent titles](05-rename-notes.md), [06 source labels](06-rename-transcripts.md), [07 Markdown text mapping](07-render-markdown-notes.md) and [01 query behavior](01-search-transcripts.md). Limit scope to the Notes collection and the open note. No cross-library query, semantic expansion, typo correction, prompt-body search or provider calls.

## Decisions and constraints

- Search note title, full readable body, linked transcript title or retained source label, and historical template name. Exclude hidden template body, user instructions, provider credentials and unrelated transcript speech. A missing source never hides a saved result. Exclude trashed notes once [03](03-delete-notes.md) exists.
- Keep a separate Notes field and query. `⌘F` focuses it from the list. Debounce 200–300 ms. Escape and clear reset it. Match all unquoted terms as partial words in any order across eligible fields. Match quoted contiguous phrases within one normalized field. Use Unicode case and whitespace normalization, with е/ё equivalence. Retain original spellings.
- Apply matching and ordering across the full SQLite collection before paging. Default active queries to Most relevant with title hits above body-only hits. Offer Newest first and Oldest first. Clear restores the prior order. Use stable ties, exact totals and 10 cards per page by default. Reset on query or order change. Stale responses cannot overwrite a newer query.
- Give each result a clean excerpt around the hit, even far beyond character 110. Show matched metadata when it explains inclusion. Distinguish initial empty library, no results, loading and retryable failure. Keep the New note action accessible.
- Search rendered text across emphasis boundaries, headings, lists, table cells and literal code. Match source expressions for math. Preserve punctuation in code. Keep control labels and generated markup out of results. Clean snippets must not expose Markdown scaffolding. Highlight without rewriting the saved answer, breaking syntax tokens, changing equations or corrupting selection. For a formula hit reveal the rendered expression and make the matching source accessible.
- On opening, reveal the first body hit when present. Metadata-only results open normally. In detail `⌘F` invokes document find. Show all matches, current marker and counter, arrows, Enter and Shift+Enter. Close without losing position. Preserve the query across Preview/Markdown mode changes and resolve positions against the active representation. Back restores the Notes query, page, order, scroll and focus.

## Interactive prototypes and review

Provide three alternatives comparing expanded cards with contextual excerpts, compact rows with matched-field labels and a split result/reading preview. Use real Markdown fixtures, multiple notes per source, an unavailable source, a late hit, a delayed query and a failing request. Provide a local resettable page and [review evidence](README.md#prototype-review-before-implementation).

Find `изучаем машинное обучение` in `Изучаем **машинное обучение** на примерах.`, navigate to code and math hits, switch modes and return. Compare a source-only hit with a title hit. Repeat at 800 × 550 and 1200 × 800. Confirm the selected treatment before app implementation.

## Acceptance scenarios

| Given | When | Then |
| --- | --- | --- |
| One phrase split by bold markers | Search the quoted visible phrase | One correct clean excerpt and intact formatted highlight |
| A long note with `loss.backward()` near the end | Search that literal code | The hit is visible in the card and the correct code block opens |
| An equation containing `E=mc^2` and a table with Cyrillic text | Search each expression | Each target can be located with the layout intact |
| A renamed source and an independent note title | Search the new source name | Linked note appears without changing its own title |
| A deleted source and later template edits | Search retained source label and original template name | Saved note remains discoverable offline |
| A term found only in the private request or source speech | Search it | No false match or hidden text in excerpts |
| A title-only match | Open and invoke local find | No fabricated body match and independent in-document search works |
| A late response, then a rename or removal | Return to the results | Current query and count are accurate with no stale cards |

## Success, cancellation and verification

Use [notes.rs](../../../apps/desktop/src-tauri/src/notes.rs) and [store.rs](../../../apps/desktop/src-tauri/src/store.rs) to trace generation, retrieval and relationships. Test text mapping, index freshness if used, ID-based matching, ranking, paging and malformed input. Automate keyboard, cancellation and rapid changes. Check rendered highlights, copying and offline restart on Mac. On [shared fixtures](README.md#test-fixtures-and-performance-targets) require warm p95 ≤ 200 ms Medium, ≤ 500 ms Large and ≤ 300 ms to readable result. Report heavy preview completion separately.

- **Redesign** if reviewers cannot tell which note matched or why.
- **Stop** for altered stored Markdown, hidden request exposure, external requests or unbounded body transfer.
- **Reject** if clearing leaves stale results, valid matches vanish, code or formulas break, or timing or navigation checks fail.

Prepare one OpenSpec change for [transcription-notes](../../../openspec/specs/transcription-notes/spec.md) with shared [workspace](../../../openspec/specs/desktop-workspace/spec.md) behavior referenced. Specify searchable fields, offset mapping, fallback and data freshness. Follow the [shared completion rules](README.md#evidence-required-for-each-change) through owner acceptance.
