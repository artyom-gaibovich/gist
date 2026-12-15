# Desktop Processing Specification

## Purpose

Recognize speech locally on macOS and optionally continue to a cloud note in a single observable operation.

## Requirements

### Requirement: Recognize locally on Mac

The Mac app SHALL recognize local files, microphone recordings and audio from one YouTube video with a local Whisper model. Each item SHALL retain its display name, course, tags and ordered speech segments on the Mac.

#### Scenario: Offline recognition

- **GIVEN** a usable model is installed
- **WHEN** a user submits a local file or finishes a microphone recording in transcription-only mode while offline
- **THEN** the app stores a readable transcript without a provider key, remote recognition or a cloud request

#### Scenario: Model unavailable

- **WHEN** the local recognition model is absent or unusable
- **THEN** the app indicates the condition, offers model setup and allows a retry after setup
- **AND** the app does not silently upload media for recognition

#### Scenario: YouTube retrieval failure

- **WHEN** fetching the submitted video fails
- **THEN** the app identifies retrieval as the failed step and offers retry before recognition
- **AND** neither a transcription nor a cloud request is created

### Requirement: Request both outputs at intake

The desktop creation form SHALL default to transcription alone and allow an explicit request for a note in the same submission with a visible cloud destination, editable prompt selection and optional instruction.

#### Scenario: Process several files

- **WHEN** a user requests both outputs for several files
- **THEN** each item has its own progress and one successful transcription is committed before its note request
- **AND** a failure for one item does not discard or prevent results for other items

#### Scenario: Record or paste a link

- **WHEN** the combined option is enabled and a user finishes recording or submits one video
- **THEN** after local recognition produces usable text the app starts generation automatically with the submitted settings
- **AND** the transcript can be opened and copied during generation

#### Scenario: Recognition yields no usable speech

- **WHEN** recognition fails or returns empty speech
- **THEN** the app reports the problem at recognition and skips note generation

### Requirement: Trace and resume each operation

The app SHALL show each item's completed, current, failed and pending steps across navigation, including media preparation, recognition and note generation when applicable. It SHALL retain completed outputs and identify the reason and recovery action for failures. Processing SHALL page job history, keep active work discoverable across all pages and open available outputs by typed ID.

#### Scenario: Retry a provider error

- **WHEN** a provider rejects a key after recognition succeeded
- **THEN** the app identifies note generation as failed, links to credentials and keeps the transcript accessible
- **AND** retry after correction reuses the saved speech without fetching or recognizing the source again
- **AND** repeated clicks during an active attempt cannot create duplicate notes

#### Scenario: Restart during a request

- **WHEN** the app restarts with a previously active step whose outcome is unknown
- **THEN** the operation shows an interruption and the last confirmed output
- **AND** a potentially billable request requires explicit retry and warns of possible previous processing

#### Scenario: Source needed for retry

- **WHEN** a failed local step no longer has its input
- **THEN** the app asks the user to select or record the source again before retry

#### Scenario: Standalone note

- **WHEN** a user starts from an existing transcription
- **THEN** the operation shows note generation and its result without adding media or recognition steps

#### Scenario: Open an output from a later job page

- **GIVEN** a job outside the first Processing page with a transcript or completed note outside the currently visible collection pages
- **WHEN** the user opens its available output and then returns
- **THEN** the correct document opens and the same job page and focus position are restored
- **AND** a combined job's transcript and note open as distinct documents even when they share an ID

#### Scenario: Reach all active jobs from any page

- **GIVEN** queued and running jobs distributed across job history
- **WHEN** the user is on any Processing page or another destination
- **THEN** the sidebar shows the global queued and running count
- **AND** from Processing the user can reach a paged view of all active jobs without traversing unrelated history
- **AND** queue progress and retry behavior remain independent of the visible page
