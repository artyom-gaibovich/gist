# Spec Delta

## ADDED Requirements

### Requirement: Scan the Notes table

The main Notes page SHALL match the Transcripts toolbar, headings, row spacing, course badges, hover, focus and pagination. Each row SHALL lead with the note title and distinguish Course, Source transcript, captured template name and Created. New note, Course and Sort by SHALL remain visible above the scrolling rows and usable independently of the sidebar.

#### Scenario: Distinguish two notes from one lecture

- **GIVEN** two templates used on the same long-titled lecture and another course with an identically named lecture
- **WHEN** a reader compares the rows at 1200 × 800 and 800 × 550
- **THEN** the reader can identify each note, its source, course, template and note creation date by keyboard, including any visually shortened labels
- **AND** opening a row exposes the corresponding saved content, provider and model
- **AND** the transcript's linked notes remain compact and independently paged

#### Scenario: Operate the toolbar without the sidebar

- **WHEN** the user searches for a course, selects it, changes Sort by and dismisses a picker using the keyboard without accessing the sidebar
- **THEN** selection has a non-color indicator, focus returns to the trigger and New note and the pager remain reachable

### Requirement: Filter Notes independently by course

Notes SHALL offer a searchable Course picker with single and multiple exact selections, All courses to clear and all courses with transcripts or classified notes. While browsing Notes, sidebar course choices SHALL filter Notes and reflect the toolbar selection. Notes navigation SHALL preserve the Transcripts view and intake draft.

#### Scenario: Start a course's first note (09.2)

- **GIVEN** a selected Transcripts filter, a partially filled intake and a course with lectures but no notes
- **WHEN** the user chooses that course from the sidebar in Notes
- **THEN** Notes stays active, both controls identify the course and the empty state explains that this course has no notes
- **AND** New note offers only that course's lectures without another course selection
- **AND** cancelling and returning to Transcripts restores the original filters, order, position and draft including any note instructions

#### Scenario: Synchronize shortcuts and clear the selection

- **WHEN** the user selects two recent courses in the Notes toolbar, chooses a single sidebar shortcut and then selects All courses
- **THEN** both shortcuts first show selection, then only the chosen course is active, then all course restrictions clear on both surfaces

### Requirement: Page and resume course results

Notes SHALL match any selected course and sort the complete matching set by note creation time, newest first by default or oldest first, with stable ties before paging. Changing courses or order SHALL restart at page one. The workspace SHALL restore the active Notes view on return and accept rows, totals, errors and controls only for the current request.

#### Scenario: Traverse two courses oldest first (09.1)

- **GIVEN** interleaved notes from three courses spanning several pages with tied times
- **WHEN** the user selects two courses from a later page and chooses Oldest first
- **THEN** page one begins with the earliest matching notes across both courses and shows the exact matching range and total
- **AND** traversing all pages twice yields the same matching IDs once per traversal and no third-course row

#### Scenario: Return from Markdown (09.5)

- **GIVEN** a focused note partway down page two with two courses selected and Oldest first
- **WHEN** the reader opens it, reads Markdown and goes back with the results unchanged
- **THEN** the same note row has visible focus at the previous scroll position on page two with the same courses, order, size and range

#### Scenario: Supersede a slow course request (09.7)

- **WHEN** the user changes courses before a previous request completes and the older response or error arrives last
- **THEN** only the latest course selection, rows, total, range and pager state are presented together
- **AND** the late response cannot change focus or display an error

#### Scenario: Retry a failed course page

- **WHEN** the current course request fails and the user invokes Retry by keyboard
- **THEN** the error is distinct from loading and empty results and the same selection, order and requested page are retried
- **AND** success restores the matching rows or explains the empty selection with New note still available
