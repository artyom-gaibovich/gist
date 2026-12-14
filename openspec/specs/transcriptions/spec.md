# Transcriptions Specification

## Purpose

Capture speech from local media, microphone recordings or a YouTube link, manage the resulting course records and prepare a prompt from a record. The detail screen displays a filename and a prompt form. Raw segments are available through the API.

## Requirements

### Requirement: T01 Browse course records

The list SHALL request the first 50 records newest first on a fresh visit and show filename, course code, section, order, deletion selection and creation time.

#### Scenario: T01.1 Initial page

- **WHEN** the user opens the list with no stored settings
- **THEN** the client requests page 0, size 50 and createdAt,desc
- **AND** the table uses page 1 and the filtered total count

#### Scenario: T01.2 Display values

- **WHEN** a row has a null section and a creation timestamp
- **THEN** the section displays “Не заполнено” and the date and time use the browser's local zone and Russian locale to the minute

#### Scenario: T01.3 Failed read

- **WHEN** the list query fails with no cached data even after its one retry
- **THEN** the table receives no rows and total zero without a dedicated failure message

#### Scenario: T01.4 Navigation

- **WHEN** the user selects the upload action or a filename
- **THEN** the corresponding upload page or that record's detail page opens
- **AND** both pages offer a return to the list

### Requirement: T02 Filter and order the collection

The collection SHALL support exact course-code membership, independent code suggestions and server paging.

#### Scenario: T02.1 Subset

- **WHEN** the user selects one or more searchable code options
- **THEN** the page resets to zero and rows match any selected code
- **AND** suggestions still include all distinct non-null codes in ascending order

#### Scenario: T02.2 No restriction

- **WHEN** the codes filter is absent, null or empty
- **THEN** all rows including null codes are eligible
- **AND** total pages equal the ceiling of matching count divided by size

#### Scenario: T02.3 Sort and return

- **WHEN** the user changes date ordering, changes page size and later remounts the list
- **THEN** filter and selected sort are restored from local storage when available
- **AND** page and size restart at 0 and 50 and missing ordering defaults to newest first

#### Scenario: T02.4 Direct requests

- **WHEN** a client requests a page directly
- **THEN** omitted page, size and sort default to 0, 20 and createdAt,desc respectively
- **AND** the offset is page times size and an out-of-range page can return no rows with a nonzero total

#### Scenario: T02.5 Invalid input

- **WHEN** a request uses a negative page, size below one, non-integer paging or an unsupported sort field or direction
- **THEN** the API rejects it with 400

### Requirement: T03 Edit record metadata

The list SHALL allow inline edits of section and order and submit both values on a valid save.

#### Scenario: T03.1 Required value

- **WHEN** a user clicks an editable value and leaves the input empty on blur or Enter
- **THEN** the field fails required validation and that save is blocked

#### Scenario: T03.2 Save

- **WHEN** the user saves a valid value by blur or Enter
- **THEN** the client sends the section and numeric order, converting a null order to zero on a section edit
- **AND** a successful response triggers a list refetch

#### Scenario: T03.3 Direct patch

- **WHEN** a caller supplies any subset of filename (fileName), code, section and order on an existing row
- **THEN** omitted fields remain unchanged, null clears a supplied field and fractional orders truncate toward zero
- **AND** an empty patch reads the record back

#### Scenario: T03.4 Missing target

- **WHEN** the target does not exist
- **THEN** PATCH produces a server error (500) and the table has no dedicated mutation error notification

### Requirement: T04 Delete selected records

Deletion SHALL operate independently on the checked IDs and refresh after all requests settle.

#### Scenario: T04.1 Selection

- **WHEN** there are no checked IDs
- **THEN** the delete action is disabled

#### Scenario: T04.2 Mixed outcome

- **WHEN** a user checks multiple IDs and deletes them, with some requests failing
- **THEN** the client issues one DELETE per ID without confirmation, clears selection on settlement while mounted and refetches
- **AND** no per-record failures are displayed

#### Scenario: T04.3 Removed record

- **WHEN** the database deletes a record with decodable tags
- **THEN** the response indicates success and linked book-node associations cascade under the archived schema

#### Scenario: T04.4 Ambiguous failure

- **WHEN** the row is absent, the delete query fails or returned tags contain a null element
- **THEN** the API answers 404 even if the row was removed before decoding failed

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

### Requirement: T06 Prepare a prompt

The form SHALL combine a record with a selected category, topic tags, audience and variant count to request a Russian prompt.

#### Scenario: T06.1 Defaults

- **WHEN** the form opens
- **THEN** category and topic tags are restored if available and saved on changes
- **AND** language is ru, audience is beginner and variants start at one

#### Scenario: T06.2 Form limits

- **WHEN** category or audience is missing or variants are outside 1 through 10
- **THEN** client validation blocks submission, with cleared variant input falling back to one

#### Scenario: T06.3 Accepted combination

- **WHEN** existing IDs, beginner, at least one topic tag and a valid variant count reach the service with well-formed segments
- **THEN** the response contains the category prompt followed by serialized language, title, topic_tags, space-joined transcription, audience_level and variants
- **AND** the page shows the returned message with preserved whitespace and a success notification

#### Scenario: T06.4 Copy

- **WHEN** a displayed prompt is copied with a clipboard API available
- **THEN** the page requests a clipboard write and announces success without awaiting confirmation

#### Scenario: T06.5 Conflicting inputs

- **WHEN** the form submits intermediate, advanced or no topic tags
- **THEN** the API rejects the request with 400 and the page reports a generic failure
- **AND** the API accepts beginner or middle, while middle has no form option

#### Scenario: T06.6 Unavailable source

- **WHEN** a referenced category or record is missing or the stored transcript cannot be mapped as segments
- **THEN** missing IDs yield 404 and malformed content can yield 500
- **AND** the UI reports failure without clearing a previous prompt

### Requirement: T07 Select local media

The upload page SHALL stage multiple files locally and require a nonempty course code, at least one selected file and at least one tag for manual submission.

#### Scenario: T07.1 Eligible selection

- **WHEN** the user chooses or drops MP4, M4A, MP3, MOV, OGG or WAV files up to and including 20 GiB each
- **THEN** the case-insensitive extension and size checks allow them into the removable list without immediate upload

#### Scenario: T07.2 Invalid batch

- **WHEN** a selection contains an oversized file or a disallowed extension
- **THEN** the shared check rejects the incoming batch and reports offending names, checking size first

#### Scenario: T07.3 Missing values

- **WHEN** the user submits without a required value
- **THEN** the manual upload mutation does not start

### Requirement: T08 Process a batch

Manual submission SHALL send one multipart request and process received files sequentially.

#### Scenario: T08.1 Send

- **WHEN** a valid form is submitted
- **THEN** the client sends available original file objects, one course code and repeated tag fields
- **AND** the manual submit and back controls are disabled while pending

#### Scenario: T08.2 Processed files

- **WHEN** all received files are processed
- **THEN** the server returns ordered results and IDs for the created records
- **AND** the page only logs the response and neither clears the form nor opens a record

#### Scenario: T08.3 Partial failure

- **WHEN** transcription of a later file fails
- **THEN** earlier records remain stored, subsequent files are skipped and the batch fails without a partial success payload
- **AND** the manual form logs the failure

#### Scenario: T08.4 Count limits

- **WHEN** a client submits more than 200 files under the files field
- **THEN** the upload interceptor rejects the request
- **AND** the form has no corresponding count check

### Requirement: T09 Record from the microphone

Microphone capture SHALL check the course code before starting and send the recording immediately on stop through batch upload.

#### Scenario: T09.1 No code or access

- **WHEN** a user tries to record without a code or microphone acquisition fails
- **THEN** a missing code blocks the permission request and an acquisition failure shows a microphone error

#### Scenario: T09.2 Recording

- **WHEN** a user starts with a code and capture succeeds
- **THEN** the control changes to finish recording
- **AND** format preference is Ogg, WebM, MP4 audio, then the browser default

#### Scenario: T09.3 Stop

- **WHEN** recording stops normally
- **THEN** the browser releases the tracks and sends one timestamp-named ogg, m4a or webm file with current code and tags without the picker checks
- **AND** the control is busy during upload and success or failure is announced

#### Scenario: T09.4 No tags

- **WHEN** the user finishes without tags
- **THEN** the client omits the tag field and the server's required array validation fails
- **AND** the page reports a recording upload failure

#### Scenario: T09.5 Stop error

- **WHEN** the recorder fails to stop
- **THEN** the page reports that recording could not be finished

### Requirement: T10 Transcribe a YouTube link

The upload page SHALL track one background transcription at a time without requiring a local file.

#### Scenario: T10.1 Open and confirm

- **WHEN** a code and at least one tag are present
- **THEN** the modal can open and accepts a trimmed nonblank URL on confirmation or Enter
- **AND** missing prerequisites or blank input produce local errors

#### Scenario: T10.2 Start

- **WHEN** the service accepts the link
- **THEN** it returns 202 and one job ID and starts single-item MP3 extraction followed by transcription
- **AND** the page announces background work, closes the modal, clears its URL and disables a second start while tracking

#### Scenario: T10.3 Rejected link

- **WHEN** an invalid URL fails server validation
- **THEN** the page reports a start failure without creating a tracked job

#### Scenario: T10.4 Progress

- **WHEN** the page has an active job ID
- **THEN** it requests status at a configured three-second interval while nonterminal
- **AND** pending covers both download and recognition

#### Scenario: T10.5 Terminal result

- **WHEN** a tracked job reports done with a transcription ID or error with a reason
- **THEN** the page announces success or the supplied error with a fallback and clears tracking
- **AND** there is no automatic navigation to the new record

#### Scenario: T10.6 Lost status

- **WHEN** the status request fails or returns 404
- **THEN** no terminal job result is inferred and no dedicated polling error is shown
- **AND** the page can remain blocked until unmounted

#### Scenario: T10.7 Expiry

- **WHEN** another transcription starts more than an hour after a previous job was created
- **THEN** even a still-pending old job loses its status entry without cancelling the underlying work

### Requirement: T11 Store recognized speech

Each successful transcription SHALL create a distinct record with original display name, supplied code and tags, and structured speech content.

#### Scenario: T11.1 Segments

- **WHEN** recognition returns timestamped lines in the expected format
- **THEN** matching lines produce trimmed text, comma-millisecond start and end timestamps and millisecond offsets in source order
- **AND** language metadata is ru regardless of recognition language

#### Scenario: T11.2 No matches

- **WHEN** recognition returns normally but no line matches
- **THEN** the stored transcription array is empty

#### Scenario: T11.3 Cleanup

- **WHEN** processing succeeds or throws after entering the transcription service
- **THEN** removal of the temporary input is attempted on both paths
- **AND** a cleanup failure is logged without changing the processing outcome

### Requirement: T12 Single-file compatibility route

The separate single-file endpoint SHALL process a single file with optional code and empty tags.

#### Scenario: T12.1 Direct upload

- **WHEN** a file reaches the single-file storage destination
- **THEN** the existing shared uploads directory is removed recursively if present and recreated before storage
- **AND** successful transcription returns an ID, temporary filename and formatted result

#### Scenario: T12.2 Unused client

- **WHEN** the legacy helper sends categoryId and code
- **THEN** the endpoint uses code and ignores categoryId
- **AND** the helper's declared prompt is absent from the returned object

### Requirement: T13 Shared temporary media retention

Temporary media for transcription and browser downloads SHALL be subject to a shared age-based cleanup pass on startup and hourly thereafter.

#### Scenario: T13.1 Stale files

- **WHEN** a cleanup pass finds a direct file in uploads whose modification age exceeds the configured threshold, six hours by default
- **THEN** it attempts deletion regardless of job status
- **AND** files exactly at the threshold, subdirectories and the separate default server-save folder are left alone

#### Scenario: T13.2 Cleanup errors

- **WHEN** the directory cannot be read or an individual file cannot be inspected or removed
- **THEN** a directory read failure ends that pass silently and an individual failure logs a warning and allows the pass to continue
