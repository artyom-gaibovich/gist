# Spec Delta

## ADDED Requirements

### Requirement: Read saved notes in Preview and Markdown

Gist SHALL open saved notes offline in Preview and provide a read-only Markdown view of the exact stored response. Both modes and copying SHALL remain accessible on parse failure. Reading, switching modes and dismissing menus SHALL preserve stored data and require no generation. The note body SHALL remain separate from its title, source, prompt and request metadata.

#### Scenario: Recover the exact answer (07.1)

- **GIVEN** a stored response with fenced code, formulas, Unicode and trailing whitespace
- **WHEN** the reader opens it, switches to Markdown and back, and chooses Copy as Markdown
- **THEN** Preview renders code and formulas and the Markdown view and clipboard match the stored string exactly
- **AND** the database is unchanged and no provider request occurs

#### Scenario: Read a legacy note without its source

- **WHEN** the reader opens an older plain text note with blank lines and a missing source
- **THEN** line breaks remain readable, the source is marked unavailable and the note can still be read and copied
- **AND** request and prompt details remain separately available and transcripts still display plain text

#### Scenario: Recover from a document parse failure

- **WHEN** parsing fails for the entire answer
- **THEN** Preview explains the fallback and shows selectable source, both modes remain reachable and the exact answer can still be copied

### Requirement: Navigate a continuous note

The reader SHALL provide continuous scrolling, pinned actions, return to top and a keyboard-navigable heading outline with distinct targets for repeated headings. It SHALL preserve in-session reading position by note identity across navigation and late rendering. Wide blocks SHALL confine horizontal scrolling to accessible local regions at supported window sizes.

#### Scenario: Scroll a wide table (07.4)

- **GIVEN** a table wider than the reading column at 800 × 550
- **WHEN** the reader scrolls the table horizontally by keyboard or pointer
- **THEN** the last cell is reachable, only the table moves horizontally and the document actions remain accessible
- **AND** long code, diagrams and equations likewise leave the window width unchanged

#### Scenario: Resume a long lecture (07.8)

- **GIVEN** repeated section headings and delayed diagrams in a long lecture
- **WHEN** the reader follows the second occurrence, scrolls within that section, leaves and returns
- **THEN** the same section and offset are restored without document pagination even after earlier diagrams finish
- **AND** return to top reaches the beginning and returning to the collection preserves its page, scroll and focus

#### Scenario: Read before diagrams finish

- **WHEN** the long lecture fixture opens repeatedly on a warm Apple Silicon desktop build
- **THEN** p95 from open dispatch to first readable Preview content is at most 500 ms
- **AND** the reader can use actions before diagram completion, whose timing is reported separately

### Requirement: Render supported blocks independently offline

Preview SHALL render Markdown, highlighted code, inline and display LaTeX and restricted Mermaid from bundled assets. Literal code SHALL take precedence over other syntax. Work SHALL be bounded by input size, nesting, complexity and time. Invalid, unsupported or excessive blocks SHALL retain readable source without disabling surrounding content.

#### Scenario: Isolate broken blocks (07.2)

- **GIVEN** a malformed equation and invalid Mermaid block between valid paragraphs
- **WHEN** the reader opens the note offline
- **THEN** each broken block shows its source, valid surrounding text renders and reading and copy actions remain usable
- **AND** a deeply nested block, timeout, unclosed fence or oversized formula cannot lock the reader or hide its source

#### Scenario: Read structured prose and tasks

- **WHEN** a note mixes H1–H6, paragraphs, emphasis, strong, strikethrough, quotes, rules, links, nested ordered and unordered lists, task lists and tables
- **THEN** the structure, heading hierarchy and task states are legible, tasks are read-only and mixed scripts and long words remain visible across appearance presets

#### Scenario: Read code and scientific material

- **WHEN** a lecture contains inline code, fenced Python, Go, Rust, SQL, JSON and shell, an unknown language, math and Mermaid flow and sequence diagrams
- **THEN** code uses monospace with whitespace preserved, known languages receive highlighting and unknown languages remain plain
- **AND** variables, fractions, matrices, integrals, systems and both diagram types render locally while currency, escaped delimiters and syntax inside code stay literal

### Requirement: Contain untrusted note content

Gist SHALL prevent note content from executing scripts or HTML, invoking privileged commands, fetching external resources, triggering callbacks or navigating the app webview. Only explicit user activation of a validated absolute HTTP(S) destination SHALL open the system browser.

#### Scenario: Block unsafe content (07.5)

- **GIVEN** a remote image, raw HTML with an event handler, a diagram callback and an unsafe link
- **WHEN** the reader opens the note, switches modes and attempts to activate the unsafe content
- **THEN** no external request, launch, script execution or content-directed privileged command occurs and Gist stays on the note

#### Scenario: Open a safe destination deliberately (07.6)

- **GIVEN** valid HTTP and HTTPS links
- **WHEN** a reader focuses a link and then explicitly activates it by keyboard or pointer
- **THEN** focus alone causes no request or launch and activation opens only that destination once in the system browser
- **AND** the webview remains on the same note at the same position

### Requirement: Copy notes and code offline

Gist SHALL offer Copy as Markdown, Copy as plain text, Copy as formatted text and independent code-block copy. Formatted copy SHALL include portable rich content and a plain alternative. All copies SHALL exclude UI and private metadata. Rich content SHALL be inert and exact source copies SHALL preserve markup as literal text. Failures SHALL be visible and allow manual selection of the requested content.

#### Scenario: Copy literal code (07.3)

- **GIVEN** fenced code containing indentation, blank lines, Markdown syntax and dollar signs
- **WHEN** the reader copies that block
- **THEN** the clipboard contains exactly the code contents including whitespace without fences, highlighting markup, language badges or controls

#### Scenario: Paste into Mac editors

- **WHEN** the reader pastes formatted content into Pages and a plain editor and separately copies plain text
- **THEN** Pages retains list structure, emphasis and code, and the plain editor receives readable text and code equivalent to plain copy
- **AND** formulas and diagrams have readable source equivalents in both formats

#### Scenario: Recover from clipboard denial

- **WHEN** writing any requested format or code block fails
- **THEN** an accessible error identifies the failure, offers selectable content for manual copy and explains any lost formatting
- **AND** dismissing the fallback restores focus and leaves the answer unchanged

### Requirement: Map readable note text to the document

Gist SHALL derive bounded readable excerpts for Notes and linked notes and expose a local text representation with locations in Preview and Markdown for future search. It SHALL retain literal code and math source and exclude formatting markers, generated labels, controls and private metadata. List requests SHALL remain bounded without full document transfers.

#### Scenario: Resolve text across markup

- **WHEN** a local consumer locates a phrase across emphasis, a repeated heading, Cyrillic table text, late code or the formula source `E=mc^2`
- **THEN** each occurrence resolves to the corresponding document span or formula in both modes without altering rendering or stored text
- **AND** the formula source remains available at its location

#### Scenario: Show clean cards

- **WHEN** the same note starts with Markdown and appears in both paged lists
- **THEN** both excerpts show the same readable prefix without scaffolding, language badges, prompt body or request instructions
- **AND** neither page includes the full document field or a prompt snapshot

### Requirement: Upgrade only exact factory prompts

New installations SHALL guide Summary, Lecture notes and Action plan to use helpful Markdown, fenced code and delimited math. An upgrade SHALL change only prompts whose ID, name and body exactly match a known factory version. Default selection, pending requests, saved snapshots and answers SHALL survive. Generation SHALL use the chosen template without silently appending formatting instructions.

#### Scenario: Upgrade twice (07.7)

- **GIVEN** a pristine factory prompt, edited and renamed variants, a deleted built-in, a custom default and existing pending and completed requests across test libraries
- **WHEN** Gist upgrades and reopens the libraries twice
- **THEN** only pristine matches gain guidance once, deleted templates stay absent and custom, renamed and edited prompts stay unchanged
- **AND** default IDs, pending work, historical snapshots and answers match the originals

#### Scenario: Preserve opt-in and recover from failure

- **WHEN** an upgrade fails partway and is retried
- **THEN** no partial rewrite survives the failure and the retry produces the same result as a clean upgrade
- **AND** no automatic generation occurs and subsequent explicit combined and standalone submissions use their selected prompt and request unchanged
