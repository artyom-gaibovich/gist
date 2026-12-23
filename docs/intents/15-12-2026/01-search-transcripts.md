# 01 · Search transcripts

## Problem and expected result

A student remembers a phrase from a two-hour lecture but has no filename or date. [App.tsx](../../../apps/desktop/src/App.tsx) currently filters exact course codes and sorts by date. The [New note picker](../../../apps/desktop/src/Notes.tsx) searches source labels. Neither finds speech in the library. A user should find a recording offline, see why it matched, jump to the passage and return to the same results.

Build on [08 paging](08-library-pagination.md) and [06 titles](06-rename-transcripts.md). Own the shared search behavior reused in [02](02-search-notes.md). Keep Transcripts and Notes independent. Leave global search, embeddings, stemming, typo correction, transcript editing and changes to course picker semantics out of scope.

## Query and list behavior

- Place a labeled search field alongside existing controls. `⌘F` focuses it from the list. Search automatically after 200–300 ms of inactivity. Escape and the clear button empty the query. A blank query restores the prior date order. Preserve course selection, including multiple exact codes. Reset to page one on query, course or sort change.
- Search current title, course code, tags and complete transcript. Apply the selected course set first. Match every unquoted term as a substring in any eligible field of the same record, in any order. Quoted phrases require contiguous normalized text in one field. Normalize case and whitespace, support Unicode and Russian е/ё equivalence, preserve original display. Treat punctuation as data. Document unfinished quote behavior and literal escaping in design.
- [store.rs](../../../apps/desktop/src-tauri/src/store.rs) stores ordered segments. Match the same text a reader sees, including phrases spanning segment boundaries. Specify how normalized offsets map to originals. Choose a local SQLite strategy that supports partial words and mixed scripts. Test it against actual requirements before committing to an index.
- With a query, default to Most relevant. Rank title matches above body-only matches. Also offer Newest first and Oldest first. Resolve ties deterministically. Return exact totals, bounded rows and relevant excerpts. Highlight the original matching text without inserting untrusted HTML. Explain tag and course matches even when no speech matches.
- Show a distinct no-results state with a clear action, a count, pending feedback and retryable errors. Keep the latest request authoritative, including after clearing the field. Exclude trashed items when [04](04-delete-transcripts.md) lands. Refresh after title changes without relying on all rows in React.

## Reading and navigation

On opening a body hit, reveal the first matching passage. In a long transcript show current and total matches, mark all body occurrences, distinguish the active one and support previous/next buttons, Enter and Shift+Enter. `⌘F` in detail opens local find. Closing it clears highlights while keeping the reading position. Metadata-only matches open normally without inventing a passage. Keep continuous text, pinned reading actions, return to top and in-session position. Back restores the list query, filters, order, page, scroll and focus.

## Three interactive prototypes

Compare an inline field with expanded table excerpts, a compact search toolbar with dedicated result rows, and a search-focused view with a passage preview beside results. Keep course filtering, paging and keyboard access in every option. Include a reset, delayed responses, zero hits, failures and a long lecture with 17 occurrences. Provide tested local launch steps and labeled screenshots per the [review guide](README.md#prototype-review-before-implementation).

Open a later page, type `градиентный спуск`, restrict to two courses, change order and open a body hit. Move to hit 3, close find and return. Clear the query, try a tag-only match, then simulate an older response arriving late. Compare discoverability at both window sizes. Obtain explicit selection before implementation.

## Acceptance scenarios

| Given | When | Then |
| --- | --- | --- |
| `Введение в машинное обучение` | Search `МАШИН`, `обучение машинное` and `машин обуч` | Each query finds and highlights the title |
| The same title only | Search `"обучение машинное"` or `нейросети` | Neither matches |
| `Ёлка` and speech split across segments | Search `елка` and a quoted phrase across the split | Both match and display the original characters |
| Matching records in three courses | Select two courses and search a shared tag | Only those two courses contribute to count and pages |
| A title hit and body-only hit | Use Most relevant, switch to date order, then clear | Title initially leads, date order works and previous library order returns |
| One term in title and another in speech | Open a result from page 3, navigate hits and go back | Body term is revealed and the previous list state returns |
| Search response arrives after clearing | Inspect the library | No stale snippets or result count replace the unfiltered view |
| A query with zero matches in a nonempty library | Clear it | Normal rows return without changing intake or course filters |

## Verification, stop conditions and handoff

Test normalization, literal punctuation, field combinations, segment joins, paging, ranking and mutations in Rust/SQLite. Automate rapid typing, Escape, keyboard focus, highlighting and return navigation. Verify offline on Apple Silicon using [the three libraries](README.md#test-fixtures-and-performance-targets). Warm p95 from dispatch to results must be ≤ 200 ms on Medium and ≤ 500 ms on Large. Open to readable result ≤ 300 ms. Measure debounce separately.

- **Redesign** if a user cannot identify the matching recording or reach its passage.
- **Stop** on network disclosure, corrupted speech or a design requiring every document body in the webview.
- **Reject** if off-page matches disappear, filters leak, stale queries win, Unicode highlights drift or timing targets fail. Clearing a query must cancel its visible effects.

Prepare one [desktop-workspace](../../../openspec/specs/desktop-workspace/spec.md) OpenSpec change. Specify query grammar, tie breaks, native payloads, index lifecycle if needed, reading navigation and reusable tests. Complete [all acceptance levels](README.md#evidence-required-for-each-change) with the owner.
