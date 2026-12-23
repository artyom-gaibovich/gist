# Spec Delta

## MODIFIED Requirements

### Requirement: Generate a note from a transcript

The app SHALL offer creation from Notes with a searchable source picker and from transcript detail with that source preselected. Both paths SHALL show the chosen source and its course, provider and model, prompt and optional instruction before submission. Source search SHALL cover the whole local transcript collection by title or course, intersect matches with any selected courses before paging and return bounded choices with stable IDs.

#### Scenario: Request a specific summary

- **WHEN** a user selects a recording and asks for its main conclusions
- **THEN** one submission sends the selected transcript, template and additional instruction to the displayed cloud model
- **AND** the request excludes media, unrelated records and unrelated credentials
- **AND** the interface distinguishes local recognition from sending text to the provider

#### Scenario: No usable source

- **WHEN** the source is missing, empty or unreadable
- **THEN** the app explains why generation is unavailable and sends no request

#### Scenario: Context limit

- **WHEN** the input exceeds the supported model context
- **THEN** the app identifies the size problem and offers a model change without silently dropping speech

#### Scenario: Output token limit reached

- **WHEN** generation reaches its configured output token limit
- **THEN** the app explains how to increase the limit in Provider settings
- **AND** an explicit retry uses the current limit for the original provider and the saved transcript, model and prompt

#### Scenario: Select a transcript outside the visible page

- **GIVEN** a transcript outside the current transcript page and other sources with the same title
- **WHEN** the user searches for it in New note by title or course and selects the matching source
- **THEN** the picker includes the correct source with enough context to distinguish duplicates
- **AND** the selection remains tied to that transcript ID through picker paging or refresh
- **AND** opening New note from that transcript preselects it even when it is outside the first picker page

#### Scenario: Choose the correct duplicate title (09.3)

- **GIVEN** two courses with a lecture named “Лекция 1” and the intended transcript beyond the first unfiltered source page
- **WHEN** the user starts New note from one filtered course, searches for “Лекция 1” and explicitly selects and submits the matching transcript to a simulated provider
- **THEN** only matching lectures from that course are offered and the chosen course is visible before submission
- **AND** one job uses the selected transcript ID and its speech, and after success the completed note appears in that course and All courses, never in the other course alone

#### Scenario: Create from a transcript outside the Notes filter

- **GIVEN** Notes is filtered to one course and an open transcript belongs to another
- **WHEN** the user opens Create note from that transcript
- **THEN** the exact source is preselected with its course visible and no generation starts
- **AND** explicit submission uses that source and preserves the previous Notes selection

## ADDED Requirements

### Requirement: Attribute completed notes to their source course

Existing and new standalone and combined notes SHALL use the source transcript's course or its last known course when available after source loss. All courses SHALL include every completed note, including those with unknown courses. Gist SHALL never infer a course from a title. Browsing and filtering SHALL leave stored content, titles, links and generation history unchanged and work offline.

#### Scenario: Read an older note without a source (09.6)

- **GIVEN** older notes with unavailable sources, one with retained course A and one with no known course but A in its title
- **WHEN** the reader filters to A, clears the filters and opens both notes offline
- **THEN** only the classified note matches A, both appear under All courses and each shows its original readable body and an unavailable source
- **AND** the known course remains selectable even without surviving lectures, the unknown course is identified as such and neither note offers an enabled source action

#### Scenario: Preserve independent results across creation paths

- **GIVEN** a combined job sharing a transcript and note ID, two standalone notes for that lecture and an unfinished generation
- **WHEN** the user filters by the lecture's course and reopens the library offline
- **THEN** the three completed notes remain individually accessible with the correct course, title, source label, body, creation time and original snapshot
- **AND** the unfinished job contributes no note or count

### Requirement: Keep composer course choices local

New note from Notes SHALL copy the selected courses, including All courses. Its searchable Course picker SHALL allow selecting one or more exact courses or clearing them without changing the originating collection. A course change SHALL clear any excluded source immediately. Only an explicit Create note with a current, usable, in-scope transcript SHALL enqueue standalone generation. Filtering, searching and cancellation SHALL send nothing to a provider.

#### Scenario: Offer the first lecture choices (09.2)

- **GIVEN** a course with transcripts and no saved notes selected in Notes
- **WHEN** the user opens New note
- **THEN** that course is selected and only its transcripts appear across all picker pages

#### Scenario: Change courses and cancel (09.4)

- **GIVEN** a usable transcript from A selected in New note
- **WHEN** the user switches to B alone and then cancels
- **THEN** the choice clears on switching and Create note stays disabled until a usable matching source is selected
- **AND** cancellation restores the original Notes filters, order, page, scroll and focus with no stored changes, new job or provider request

#### Scenario: Broaden a search and retain a valid source

- **WHEN** the user searches within two courses, pages the matches, selects a lecture and clears the course restriction
- **THEN** the search covers all courses from page one and the still-usable transcript remains selected by ID
- **AND** a later empty search shows no matches without changing the library filters

#### Scenario: Reject stale source data (09.7)

- **WHEN** an earlier source page or selection check arrives after a course change, or a chosen transcript becomes unavailable before submission
- **THEN** late results and errors cannot replace current choices or enable an excluded transcript
- **AND** an invalid submission creates no job and sends no request, with an explanation and a way to choose again

#### Scenario: Recover a source page

- **WHEN** loading a filtered source page fails and the user chooses Retry
- **THEN** the same courses, search term and page are requested again and only current matching choices are offered
- **AND** retrying the lookup never starts generation
