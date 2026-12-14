## MODIFIED Requirements

### Requirement: T05 Retrieve a record

The detail screen SHALL use the filename from the full record and display readable speech in source order with a full-text copy action.

#### Scenario: T05.1 Open detail

- **WHEN** a user follows a filename
- **THEN** record and category lookups run separately with one retry each
- **AND** the record supplies the heading and the existing prompt form remains available even without category data

#### Scenario: T05.2 Text view via API

- **WHEN** a caller requests textOnly=true for content containing a transcription array
- **THEN** the array is replaced in the response with space-joined text, missing text contributing empty strings
- **AND** other content properties are retained and storage is unchanged

#### Scenario: T05.3 Other shapes

- **WHEN** textOnly is absent or false, or content has no transcription array
- **THEN** content is returned unchanged

#### Scenario: T05.4 Missing record

- **WHEN** an unknown ID is requested
- **THEN** the API returns 404 and the page has no specific missing-record screen

#### Scenario: T05.5 Copy transcript

- **WHEN** a user copies a transcript with multiple segments
- **THEN** the clipboard receives all segment texts joined in source order with spaces, excluding labels, timestamps, prompts and notes
- **AND** success is shown only after the clipboard write succeeds

#### Scenario: T05.6 Clipboard unavailable

- **WHEN** clipboard access is unavailable or the write fails
- **THEN** the app explains that copying failed and leaves selectable plain text available for manual copying

#### Scenario: T05.7 Unusable content

- **WHEN** a record has no readable speech
- **THEN** the app indicates that text is unavailable and disables copying and note generation
