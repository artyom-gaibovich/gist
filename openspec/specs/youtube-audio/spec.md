# YouTube audio Specification

## Purpose

Obtain MP3 audio from a video or playlist in a browser or leave the output on the server. These jobs do not create transcription records.

## Requirements

### Requirement: A01 Resolve links and choose a destination

The audio page SHALL resolve a link into one job per returned entry and use the same destination for the entire submission.

#### Scenario: A01.1 Choose mode

- **WHEN** the user presses Enter or chooses browser download
- **THEN** the trimmed link is submitted for streaming, while the separate server action requests saving
- **AND** a blank link is blocked and both actions and input are disabled during submission

#### Scenario: A01.2 Expansion

- **WHEN** the resolver returns a nonempty sequence for a video or playlist
- **THEN** the service returns 202 with one ID and optional title per entry in resolver order
- **AND** the page prepends the group, clears the input and announces a single addition or the count

#### Scenario: A01.3 No entries

- **WHEN** resolution completes without entries
- **THEN** the API returns 404 before creating jobs and the page reports a generic start failure
- **AND** the page's specific empty-list notification requires a successful empty response

#### Scenario: A01.4 Rejected submission

- **WHEN** the URL fails API validation or resolution fails before scheduling
- **THEN** validation returns 400 or a downloader failure returns 500
- **AND** the UI keeps the link and adds no rows

### Requirement: A02 Track independent audio jobs

Audio jobs SHALL share an audio-only queue across both destinations, with three simultaneous downloads by default.

#### Scenario: A02.1 Overflow

- **WHEN** all audio slots are occupied
- **THEN** later jobs remain pending until released in waiting order
- **AND** each running job becomes processing and then done or error, releasing its slot even on failure

#### Scenario: A02.2 Observe

- **WHEN** a row is mounted
- **THEN** status polling is configured at 2.5-second intervals until done or error
- **AND** the status filename takes precedence over the entry title and submitted link, and processing is distinguished from waiting

#### Scenario: A02.3 Failure

- **WHEN** the job reports error
- **THEN** the row shows failure and the available reason without starting a file transfer

#### Scenario: A02.4 Unknown ID

- **WHEN** the service cannot find the requested job
- **THEN** it returns 404 and the row has no separate request-error state, appearing queued if it has no data

#### Scenario: A02.5 Dismiss

- **WHEN** the user removes a row or leaves the page
- **THEN** the discarded row is no longer tracked by the page and no cancellation is sent

#### Scenario: A02.6 Prune

- **WHEN** a new audio job is created
- **THEN** finished audio jobs older than one hour from creation are pruned and active jobs remain

### Requirement: A03 Download a temporary MP3

A completed stream-mode row SHALL attempt one automatic transfer per mounted row.

#### Scenario: A03.1 Available file

- **WHEN** a completed temporary file exists and the browser receives it
- **THEN** the service streams audio/mpeg with length and attachment name
- **AND** the browser shows rounded transfer percent when total is known or an active bar otherwise and triggers a download with the decoded name or youtube-audio.mp3

#### Scenario: A03.2 Transfer outcome

- **WHEN** the browser triggers the download or the transfer throws
- **THEN** the row reports downloaded after triggering the link or reports a save error on exception
- **AND** it does not automatically retry the transfer

#### Scenario: A03.3 Unavailable file

- **WHEN** the job is missing, unfinished or has no temporary filename
- **THEN** the file request returns 404

#### Scenario: A03.4 Disposal

- **WHEN** the response finishes, closes or the stream errors
- **THEN** the service attempts to delete the temporary file without resetting done status
- **AND** a later request for an already removed file can fail with 500

### Requirement: A04 Keep MP3 output on the server

Server-save jobs SHALL request title-based MP3 output in the configured downloads directory and skip browser transfer.

#### Scenario: A04.1 Saved

- **WHEN** a save-mode row receives done
- **THEN** the row displays a saved-on-server label and the reported path when nonempty
- **AND** the default downloads directory is outside temporary cleanup

#### Scenario: A04.2 Access

- **WHEN** a caller requests the file endpoint for a completed server-save job
- **THEN** the service answers 404 because this mode provides no temporary filename
