# Desktop Processing Delta

## MODIFIED Requirements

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
