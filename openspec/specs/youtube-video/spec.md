# YouTube video Specification

## Purpose

Request individual video downloads with a quality preference and transfer the resulting file to the browser. The video page has no server-save or transcription action.

## Requirements

### Requirement: V01 Queue one video

The video page SHALL submit one trimmed link and the selected quality per action, with best selected initially.

#### Scenario: V01.1 Start

- **WHEN** the user presses Enter or adds a nonblank link
- **THEN** the URL input and add action are disabled while the start request is pending
- **AND** acceptance returns 202 and one job ID without waiting for extraction

#### Scenario: V01.2 Row creation

- **WHEN** a start succeeds
- **THEN** the page prepends a row with the submitted URL and quality, clears only the URL and announces the addition
- **AND** other jobs may still be running

#### Scenario: V01.3 Invalid input

- **WHEN** the link is blank or the API rejects a malformed URL or unsupported quality
- **THEN** blank input is rejected locally, API validation failures return 400 and show a generic start error
- **AND** no row is added

### Requirement: V02 Apply a quality preference

The video service SHALL request a single video with audio and prefer MP4 merging for best, 1080, 720, 480 or 360.

#### Scenario: V02.1 Best

- **WHEN** quality is best or omitted by an API caller
- **THEN** the downloader requests the best video and audio combination with a best single-stream fallback

#### Scenario: V02.2 Numeric preset

- **WHEN** a height preset is chosen
- **THEN** the downloader first tries video up to that height with audio, then a combined stream up to that height, then unrestricted best
- **AND** the row shows the requested quality even if the fallback exceeds it

#### Scenario: V02.3 Output assumption

- **WHEN** the downloader exits successfully
- **THEN** the job advertises a title-based MP4 name, falling back to youtube-video.mp4
- **AND** the existence of the assumed MP4 is checked only when requested

### Requirement: V03 Track video processing

Video downloads SHALL use an independent queue with three concurrent slots by default and per-row status.

#### Scenario: V03.1 Waiting

- **WHEN** all video slots are in use
- **THEN** pending jobs wait in arrival order, become processing on acquisition and release the slot on success or failure

#### Scenario: V03.2 Observation

- **WHEN** the row is mounted
- **THEN** it requests status at a configured 2.5-second interval until done or error
- **AND** the filename replaces the URL when available and failed jobs show the supplied reason if present

#### Scenario: V03.3 Lost status

- **WHEN** the API returns 404 for an unknown job
- **THEN** the row has no distinct polling failure display and falls back to waiting without status data

#### Scenario: V03.4 Dismissal

- **WHEN** a row is removed or the page unmounts
- **THEN** the discarded row is no longer tracked by the page and no cancellation is sent

#### Scenario: V03.5 Expiry

- **WHEN** a new video job is created
- **THEN** only done or error video entries older than one hour since creation are pruned

### Requirement: V04 Transfer the completed video

A row reporting done SHALL automatically attempt a single browser download during its mounted lifetime.

#### Scenario: V04.1 Ready

- **WHEN** the expected MP4 exists and the transfer succeeds
- **THEN** the service streams video/mp4 with length and attachment name
- **AND** the browser displays rounded transfer percent or an active bar without a known total and triggers a download using the decoded filename or youtube-video.mp4

#### Scenario: V04.2 Outcome

- **WHEN** the browser triggers a save or the transfer throws
- **THEN** the row reports downloaded after triggering the link or reports a save error without automatically retrying

#### Scenario: V04.3 File request

- **WHEN** the job is absent, unfinished or lacks a temporary filename
- **THEN** the file endpoint answers 404

#### Scenario: V04.4 Disposal

- **WHEN** the response finishes, closes or the stream errors
- **THEN** deletion is attempted while the job remains done
- **AND** a subsequent request for missing bytes can fail with 500
