# 07 · Render Markdown notes

## Problem, evidence and desired outcome

[Reading in App.tsx](../../../apps/desktop/src/App.tsx) outputs a string and copies it with `writeText`. [Notes.tsx](../../../apps/desktop/src/Notes.tsx) truncates the first 110 raw characters. A reader sees literal fences, headings and math delimiters. A long lecture should be comfortable to study offline, including its code and equations. A reader must also be able to recover the exact model response and reuse it in another editor.

This brief owns note presentation, safe copy formats, a text representation for [02 search](02-search-notes.md) and factory prompt guidance. Keep [05 titles](05-rename-notes.md), transcript plain text, the original answer and historical prompts intact. No body editing, cloud rendering, automatic regeneration, file export or executable content.

## Reading behavior

- Open saved notes in Preview by default. Provide a Markdown view of the unmodified stored string. Keep both modes accessible when parsing fails. Use continuous scrolling, pinned actions, return to top for long documents, in-session position restoration and a navigable outline built from headings. Distinguish repeated headings. Keep prompt and request metadata separate.
- Render H1–H6, paragraphs, emphasis, strong, strikethrough, quotes, rules, links, ordered and unordered nested lists, read-only task lists and tables. Handle mixed scripts and plain text with meaningful line breaks. Use a comfortable line length, clear heading hierarchy, legible spacing and theme-aware contrast. Avoid full-window horizontal overflow. Wide tables, code, diagrams and math stay inside their own accessible regions.
- Render inline code and fenced blocks with a monospace font, language-aware highlighting, independent copy and plain fallback for unknown languages. Preserve whitespace. Copy only code contents, without fences or UI labels.
- Support inline and display LaTeX including fractions, matrices, integrals and systems. Define delimiter behavior in design, covering dollar amounts and escaped delimiters. Never interpret markup inside literal code as math or diagrams.
- Render Mermaid locally with restricted features and bounded work. Load heavy blocks independently. Unknown, invalid or excessive input falls back to readable source for that block. The rest of the document and its controls remain usable.
- Expose Copy as Markdown (exact body), Copy as plain text (readable content and code) and Copy as formatted text (portable rich clipboard content with a plain alternative). Preserve sensible lists, emphasis and code in compatible editors. Document fallback for math and diagrams. Verify pasting into Pages and a plain editor on Mac. Report clipboard failure visibly and provide a manual selection path for the requested content.
- Use clean readable text for previews and search. Preserve a mapping between searchable text and document locations for headings, inline styles, tables and code. Include math source for exact expression lookup. Let [02](02-search-notes.md) navigate to a matching formula without altering its rendering. Exclude controls, language badges and hidden prompt data from preview text.

## Safety, storage and generation

Treat model output as untrusted. [Tauri configuration](../../../apps/desktop/src-tauri/tauri.conf.json) limits resources. Bundle parser, fonts, math, diagram and highlighting assets locally. Forbid arbitrary HTML execution, scripts, event handlers, remote images, automatic navigation, diagram callbacks, external resource fetches and unsafe URL schemes. Keep untrusted markup away from privileged IPC. Only explicit activation of a validated HTTP(S) link may open the system browser. Never navigate the app webview away from Gist. Document any minimal native capability needed. Define and test resource bounds and safe failure for deeply nested or huge blocks. Review dependency size, licensing and CSP compatibility.

[store.rs](../../../apps/desktop/src-tauri/src/store.rs) seeds Summary, Lecture notes and Action plan. [prompts.rs](../../../apps/desktop/src-tauri/src/prompts.rs) allows users to edit them. Guide new factory templates to use Markdown when helpful, including fenced code and properly delimited math. Upgrade an existing built-in only when its ID, name and body exactly match a known factory version. Preserve renamed, edited, custom and deleted templates, current default selection, pending requests and all saved snapshots. Do not inject extra instructions into user templates. Test with local responses and no provider calls.

## Prototype and visual review

Create **three** live alternatives for long-form reading. Compare a centered reading column with collapsible outline, a persistent outline alongside the document, and a compact layout with an outline popover. Vary typography and code and formula presentation deliberately. Use real offline renderers, identical fixture bodies and working mode, outline and copy controls. Follow the [local launch and review checklist](README.md#prototype-review-before-implementation). Label any browser-only limitations. Wait for the owner's selection.

| Required fixture | Inspect in prototype and native app |
| --- | --- |
| Programming lecture | Python, Go, Rust, SQL, JSON and shell, unknown language, copy whitespace |
| Mathematics lecture | Inline variables, matrix, fraction, integral, system, literal currency |
| Architecture notes | Mermaid flow and sequence diagrams, invalid diagram between valid paragraphs |
| Meeting summary | Nested lists, tasks, tables, links, emphasis, quotes |
| Long academic lecture | H1–H6, repeated headings, outline, return to top, 20–30 minute reading review |
| Mixed language | Cyrillic, English, Unicode, emoji and long words |
| Broken Markdown | Unclosed fences, malformed math and unsupported syntax |
| Plain text | Old note with blank lines, no explicit Markdown and a missing source |
| Unsafe content | Inert HTML, blocked remote image, unsafe link and diagram interaction |
| Very long lines | Wide table, unbroken code, oversized equation and resource limit fallback |

Open each fixture offline, toggle modes, navigate through the outline and copy each format. Compare at 1200 × 800 and 800 × 550 across themes. Inspect the first screen before diagrams complete. Check that the right edge, bottom and keyboard focus remain reachable.

## Acceptance scenarios

| Given | When | Then |
| --- | --- | --- |
| A stored response containing fences and formulas | Switch modes twice and copy Markdown | Preview renders, the copied source matches the stored string and the database is unchanged |
| A malformed equation and invalid Mermaid block | Open offline | Broken blocks show source, valid surrounding text and actions remain usable |
| A code sample containing Markdown and dollar signs | Copy the block | Literal content and indentation are preserved, with no UI chrome |
| A wide table in the smallest window | Scroll horizontally within it | Only the table scrolls and document actions remain accessible |
| A remote image and unsafe link | Open, switch modes and activate the unsafe link | No request, external launch, script execution or privileged command occurs |
| A valid HTTP(S) link | Activate it explicitly | Only the system browser opens the destination |
| A customized factory prompt and a pristine one | Upgrade twice | Only the pristine template receives the new instruction, old snapshots and chosen default match |
| A long lecture with diagrams | Follow an outline entry, leave and return | Correct section and reading position are restored without pagination |

## Verification, cancellation and completion

Automate parser fixtures, source equality, safe URLs, isolated failures, template migrations, clipboard payloads and text mapping. Check the native webview offline with network observation, actual clipboard recipients and delayed heavy blocks. Record warm p95 ≤ 500 ms to first readable long preview, plus diagram completion time. Verify all fixtures and the approved visual design.

- **Redesign** if long reading is uncomfortable or readers cannot find source and copy actions. Switching modes or dismissing a menu never changes stored data.
- **Stop** on uncontrolled external requests, executable provider content, UI lockup, source loss or a required relaxation of isolation without review.
- **Reject** for broken offline reading, incorrect copying, page-wide overflow, hidden text, template regression or unmet timings.

Prepare one [transcription-notes](../../../openspec/specs/transcription-notes/spec.md) OpenSpec change. Specify supported syntax, error isolation, clipboard fallbacks, prompt migration, search representation and test corpus. Complete the [five evidence levels](README.md#evidence-required-for-each-change), including explicit prototype and native acceptance.
