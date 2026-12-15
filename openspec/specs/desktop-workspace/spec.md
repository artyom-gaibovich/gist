# Desktop Workspace Specification

## Purpose

Keep frequent transcription actions close to the course library and support a configurable desktop appearance.

## Requirements

### Requirement: Navigate by destination

The Mac workspace SHALL open with an inline creation form above the transcription list. The sidebar SHALL offer transcription creation, the library, notes, processing, YouTube downloads and settings.

#### Scenario: Choose input

- **WHEN** a user switches between files, microphone and YouTube in the form
- **THEN** the course and tags stay in place and the source-specific controls change
- **AND** these three sources have no duplicate sidebar entries

#### Scenario: Return to the library

- **WHEN** the user collapses and reopens the form
- **THEN** the current library filters and ordering are preserved

### Requirement: Navigate a large collection

The workspace SHALL bound recent course shortcuts to four, offer search across all course codes and allow multiple exact course filters.

#### Scenario: Find an older course

- **GIVEN** 120 distinct course codes
- **WHEN** a user searches by part of an older code and selects it
- **THEN** the library shows matching records and updates the recent shortcuts
- **AND** the creation form accepts an existing code or a new nonblank code

#### Scenario: Operate selectors by keyboard

- **WHEN** a user opens a styled selector for a course, order, download option or setting
- **THEN** arrow keys move the highlight, Enter selects and Escape dismisses the menu with focus restored

### Requirement: Personalize appearance

The desktop app SHALL offer dark theme presets and independent accent selection with a dark blue initial palette.

#### Scenario: Change appearance

- **WHEN** a user changes the theme and accent in settings
- **THEN** controls, menus, focus and selected states reflect the choice across screens and after restart
- **AND** progress and errors also have text labels independent of color

### Requirement: Present the desktop app as Gist

The desktop app SHALL use the Gist name in its window, workspace and macOS distribution. Switching from an earlier ReelText installation SHALL preserve access to existing app data and provider credentials, subject to macOS permissions.

#### Scenario: Open a Gist disk image

- **WHEN** a user opens a current macOS disk image and runs the app it contains
- **THEN** the app bundle, window title and workspace identify it as Gist
- **AND** the app bundle displays the Gist icon

#### Scenario: Upgrade from ReelText

- **GIVEN** an existing ReelText library and configured provider
- **WHEN** the user quits ReelText and launches Gist under the same macOS account
- **THEN** existing transcripts, notes and settings are available without importing them
- **AND** Gist uses the saved provider credentials after any required macOS authorization

### Requirement: Page desktop collections

The desktop workspace SHALL return bounded summaries, an exact matching total and a coherent range for each page. It SHALL apply matching, filters and stable ordering before paging. Full documents and prompt snapshots SHALL be loaded on demand by typed ID. Collection browsing SHALL work offline.

#### Scenario: First and last ranges

- **GIVEN** 1,248 matching records at 25 per page
- **WHEN** the user opens page 1 and then page 50
- **THEN** the ranges are 1–25 and 1,226–1,248 of 1,248
- **AND** Previous is disabled on page 1 and Next is disabled on page 50

#### Scenario: Stable traversal with tied timestamps

- **GIVEN** 51 rows, many sharing a creation time
- **WHEN** the user traverses all pages twice with the same query, filters, order and size and without writes
- **THEN** every matching ID appears exactly once per traversal and in the same order

#### Scenario: A writer changes the collection during a read

- **WHEN** a background write overlaps a page request
- **THEN** the returned rows, total and range agree with a single committed view of the collection
- **AND** the next refresh can reflect the write without increasing the number of rendered rows beyond the selected size

### Requirement: Keep collection navigation visible

The desktop workspace SHALL keep the sidebar, section title, applicable search and filters, table headers and pager visible while collection rows scroll. The pager SHALL show the range, total, page size, boundary-aware directions and access to any valid page. It SHALL expose the current page and keep controls reachable by keyboard.

#### Scenario: Jump from either window size

- **GIVEN** at least 37 pages at both 1200 × 800 and 800 × 550
- **WHEN** the user scrolls the rows and jumps to page 37 by keyboard
- **THEN** the pager remains visible, the current page and range are announced, and focus is visible
- **AND** numbered navigation uses ellipses for omitted ranges and the compact layout offers direct page entry

#### Scenario: Cancel or correct page entry

- **WHEN** the user enters an out-of-range or invalid page number and then cancels
- **THEN** the invalid value never changes the displayed page
- **AND** the prior page, range and scroll position remain and focus returns to the entry trigger

#### Scenario: Use expanded intake at minimum height

- **GIVEN** the 800 × 550 workspace with transcript rows available
- **WHEN** the user expands a populated intake and uses its controls
- **THEN** intake remains independently usable and at least one row remains visible with the pager reachable
- **AND** collapsing and reopening intake preserves the current library filters and ordering

### Requirement: Remember page size and collection position

The workspace SHALL save page size per collection and restart collections on page one. Within a session it SHALL restore query, filters, sort order, page, scroll position and focus when returning from a reader or another section. It SHALL reset to page one on a query, filter or order change and preserve the first visible item on a size change where that item still matches.

#### Scenario: Return to the same viewport and item

- **GIVEN** page 7 is scrolled partway down and a row has focus
- **WHEN** the user opens a document, returns, visits Notes and returns again
- **THEN** page 7, its prior scroll position and the same focused item are restored

#### Scenario: Resize around the first visible item

- **GIVEN** page 7 at 25 per page and item 151 is first visible
- **WHEN** the user switches to 50 per page and then changes course
- **THEN** page 4 contains item 151 after the size change
- **AND** the filtered results start at page 1

#### Scenario: Restore independent sizes offline

- **GIVEN** Notes uses 25 and Transcripts uses 10
- **WHEN** Gist restarts offline
- **THEN** each section opens at page 1 with its saved size

#### Scenario: Apply collection size options

- **WHEN** the user opens a collection with no saved size
- **THEN** Transcripts and Processing default to 25 and Notes defaults to 10
- **AND** their available sizes are 10, 25, 50 and 100
- **AND** linked notes default to 5 with choices 5, 10 and 25
- **AND** a collection with search enabled uses the same size for its search results

### Requirement: Keep page state coherent during refresh

The workspace SHALL apply only the current request's results and errors. It SHALL preserve a valid page and reader during background refresh, clamp to a valid last page when removal makes the current page invalid, and distinguish loading, empty collection, no matches and fetch failure with Retry.

#### Scenario: Ignore a delayed older page

- **GIVEN** a delayed page 2 request
- **WHEN** the user requests page 3 and the page 2 response finishes later
- **THEN** page 3 and its total remain visible
- **AND** a stale error has no effect after navigation or a collection refresh

#### Scenario: Remove the last item on the last page

- **GIVEN** page 3 contains the last item of 51 rows at 25 per page
- **WHEN** that item is removed and a later refresh finds the collection empty
- **THEN** the workspace first shows page 2 and later the empty state
- **AND** the empty state has no numbered page or actionable direction

#### Scenario: Refresh while reading

- **GIVEN** a document opened from a later page
- **WHEN** a new job changes the library during reading
- **THEN** the same document remains open at its reading position
- **AND** the return view retains its prior page while that page is valid

#### Scenario: Distinguish pending results from errors and no matches

- **WHEN** a page request is pending, fails and is retried
- **THEN** the workspace shows loading, then an error and a keyboard-reachable Retry for that request
- **AND** a successful response with no rows distinguishes a nonempty collection with no matches from an empty collection

### Requirement: Scope selection in paged collections

Where selection is enabled, the workspace SHALL scope selection by collection, query and filters, and identify rows by entity type and ID. With list focus, ⌘A SHALL select the current page. A separate action SHALL select the entire matching set with its exact count. Whole-set removal SHALL require explicit confirmation.

#### Scenario: Select a page and then the whole matching set

- **GIVEN** 64 matches in a selection-enabled collection and 10 rows on the current page
- **WHEN** the user presses ⌘A in the list, selects all matches and changes the query or a filter
- **THEN** the selected count changes from 10 to 64 to zero
- **AND** a transcript and a note sharing an ID are independently selectable

#### Scenario: Retain native text selection and cancel removal

- **WHEN** the user presses ⌘A in a text field or reading view, or cancels confirmation of whole-set removal
- **THEN** the shortcut uses native text selection in those contexts and cancelling removal leaves the stored collection unchanged

#### Scenario: Use the paging rules when Trash is available

- **WHEN** a collection implements the Trash destination
- **THEN** Trash has its own saved page size, defaults to 25 and offers 10, 25, 50 and 100
- **AND** the same navigation, refresh and selection rules apply
