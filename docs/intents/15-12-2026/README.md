# Gist desktop product intents

These ten briefs describe product changes for the Apple Silicon macOS app. The starting observations in briefs 01–08 refer to `ec9a783`. Recheck each brief against the checkout used for the change. The sequence records delivery order and does not imply formal acceptance.

## Start a session

Give the next session one brief and this index. A suitable first request is

> Read AGENTS.md, docs/intents/15-12-2026/README.md and docs/intents/15-12-2026/09-notes-by-course.md. Prepare one spec-driven OpenSpec change for browsing and creating notes by course. Trace the acceptance scenarios into requirements and tasks. Identify conflicts with the current app before making design choices. Keep implementation behind prototype approval. Do not publish a release.

Use `../../../openspec/config.yaml` at the repository root and the current [specs](../../../openspec/specs/). Check existing changes first. Prepare a proposal, design, capability deltas and ordered tasks. Use scenarios with observable outcomes. Run `openspec validate --all --strict`. If asked only for a proposal, stop there. If asked to proceed through prototyping, follow the review process below. Keep all project prose, comments and UI labels in English. Preserve original-language test inputs.

## Recommended sequence

Each row is a separately reviewable change. Its number identifies the brief, not its position in the sequence. Extend existing capabilities where appropriate. Desktop commands use Tauri. Inherited web endpoints do not define the new desktop UI.

| Step | Intent | Deliverable and dependency |
| --- | --- | --- |
| 1 | [08 · Library pagination](08-library-pagination.md) | Page queries, fixed controls, navigation state and selection rules. Provide extension points for later search and Trash. |
| 2 | [06 · Rename transcripts](06-rename-transcripts.md) | Editable transcript identity, live source labels and shared action patterns. |
| 3 | [05 · Rename notes](05-rename-notes.md) | Independent titles, including migration of old results. |
| 4 | [07 · Render Markdown notes](07-render-markdown-notes.md) | Completed. Reading modes, safe rendering, copy formats and searchable text representation. |
| 5 | [09 · Notes by course](09-notes-by-course.md) | Use the Transcripts table layout in Notes. Filter by course and carry the selection into New note. |
| 6 | [10 · Hide the sidebar](10-hide-sidebar.md) | Let readers hide and restore the sidebar without losing their place or access to course filters. |
| 7 | [01 · Search transcripts](01-search-transcripts.md) | Shared local query semantics, snippets and document navigation on paged results. |
| 8 | [02 · Search notes](02-search-notes.md) | Search rendered content, independent titles and source metadata within the selected courses. |
| 9 | [03 · Delete notes](03-delete-notes.md) | Shared Trash, bulk operations and independent note disposal. |
| 10 | [04 · Delete transcripts](04-delete-transcripts.md) | Source lifecycle, queue safeguards and mixed Trash operations. |

If delivered out of order, inspect missing prerequisites and describe the smallest compatible interface in the design. Keep a single owner for each shared behavior. Test future consumers with fixtures until they exist. Never add a dead tab, unavailable action or second implementation to simulate a later change.

## Shared product rules

- Preserve [variant C](../../desktop/ReelText-prototype.html), including the inline intake above the library. Use the current desktop app for behavior and visual details that have evolved. Preserve the course filters, creation flow, appearance preferences and accessibility of keyboard actions.
- Use one contextual action set for `…` and secondary click in lists and detail. Offer applicable actions such as Open, Rename, Copy text and Create note. Separate Move to Trash visually. Keep visible focus, restore it on dismissal, and avoid using color alone for meaning.
- Treat IDs as stable across rename, filtering, restart and restore. A transcript and its combined note can share a job ID. Use entity type as well as ID. A title, row number or page position is never an identifier.
- Page after matching and ordering. Use a deterministic tie break. A refresh must not replace a more recent query, resurrect removed rows, or reset the reader. Include the query, filters, order, page, scroll and selection scope in navigation tests. A detail view can reference an item outside the current page.
- Keep generation opt-in. Preserve Whisper defaults, Keychain, prompt snapshots, existing notes and explicit retry after interruption. Local operations must work offline and never send a query, document or prompt to a provider. No billable requests are needed for verification.
- Before any storage change, exercise upgrades on disposable copies of the previous schema. Compare counts, IDs, segment order and contents, note bodies, links, timestamps, custom prompts, defaults, job states and generation snapshots before and after. Allow only the intended difference. Verify reopening, repeated initialization and injected failure with recovery. Do not touch the user's live library, credentials or media.

## Prototype review before implementation

1. Build each brief's interactive alternatives under `docs/prototypes/<intent-id>/` in the future change. This is a suggested location. Include a local entry page, variant switcher, scenario chooser, reset and realistic synthetic fixtures. Use the same data across alternatives. Vary interaction or layout meaningfully. Mock native commands and errors. Bundle required assets locally.
2. Supply the actual path and exact launch command or local URL. For a self-contained prototype, open its `index.html` in a browser. If a server is needed, document how to start and stop it and provide the tested URL. Do not require Tauri, a provider account or access to personal data for prototype review.
3. Exercise every variant at 1200 × 800 and 800 × 550. Capture labeled screenshots of normal, boundary and failure states. Check Midnight, Graphite and Plum, plus Blue, Lavender, Pink and Amber accents, focus visibility, keyboard navigation and overflow. Include a matrix of tested combinations.
4. Present links, screenshots, differences, recommendation, limitations and a short click-through checklist. Ask the owner to choose, combine, revise or reject. Wait for explicit approval before implementing production behavior. Record the chosen version, adjustments and date in the change. Revisit material deviations.
5. Compare the native build with the approved prototype on the same fixtures and window sizes. Capture discrepancies alongside the reference. A browser mock proves interaction only. Record native behavior separately.

## Test fixtures and performance targets

Use reproducible synthetic data. Record seed, generator, text lengths, disk size and machine configuration. Include courses with 120 distinct codes, duplicated titles and timestamps, Cyrillic and English, Unicode, multi-hour lectures, short recordings, multiple notes per source, missing sources and standalone and combined jobs. Use actual text volumes instead of empty rows.

| Library | Transcripts | Notes |
| --- | ---: | ---: |
| Small | 50 | 100 |
| Medium | 500 | 1,000 |
| Large | 5,000 | 10,000 |

| Operation | Warm p95 target on Apple Silicon |
| --- | ---: |
| Search to first usable results on Medium / Large | ≤ 200 ms / ≤ 500 ms |
| Open search result to readable content | ≤ 300 ms |
| Save one title, move one item to Trash or restore one item | ≤ 200 ms each |
| First readable content of a long Markdown note | ≤ 500 ms |

Measure from dispatch to visible committed state, excluding the separately reported 200–300 ms search debounce. Report first readable search content and full Markdown preview separately. Complex diagrams may finish later. Record macOS, chip, memory, build mode, warm-up, sample count, timings and failures. Include common, rare, absent and multi-term queries. Report cold start and peak memory separately. No target is a measured result. Report misses for review instead of quietly weakening a threshold.

## Evidence required for each change

| Level | Required evidence |
| --- | --- |
| Specification | Map each brief scenario to a requirement, task, check and result. Validate all changes strictly. |
| Automated | Run relevant Rust/SQLite and UI checks, including negative cases. Add a repeatable UI harness where needed. A TypeScript build alone does not exercise interactions. |
| Visual | Side-by-side prototype and application captures with approved deviations. |
| Native | Real macOS Tauri window, keyboard, offline restart, data checks and applicable timings. Follow the [desktop build guide](../../../.agents/skills/desktop-build/SKILL.md) with an isolated test profile. |
| User | Deliver a runnable build or tested launch steps, a manual checklist, observations, outstanding risks and unverified cases. Obtain explicit final acceptance. |

From the repository root, the standard checks are

```sh
openspec validate --all --strict
(cd apps/desktop && bun install --frozen-lockfile && bun run build)
cargo test --locked --lib --manifest-path apps/desktop/src-tauri/Cargo.toml
```

Some Rust tests need loopback. Review ignored tests before running any that involve Keychain, YouTube or paid services. Record actual commands and outcomes. Mark skipped checks as unverified. Keep publication separate.

**Decision rules.** A rejected concept returns to product review. A data, privacy or architectural hazard stops the affected implementation until resolved. A failed scenario or missing evidence blocks final acceptance. A user cancelling a UI action must leave the corresponding stored data unchanged. Each brief gives additional concrete examples.
