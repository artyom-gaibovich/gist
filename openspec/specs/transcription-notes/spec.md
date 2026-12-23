# Transcription Notes Specification

## Purpose

Turn a selected transcript into a reusable note with a configurable cloud language model, preserving the original speech.

## Requirements

### Requirement: Configure cloud generation

The Mac app SHALL support a choice of cloud providers, a model, a positive configurable maximum output token limit and a replaceable or removable API key per provider. Credentials SHALL be stored in the system credential store and excluded from readable settings, notes, errors and logs.

#### Scenario: Configure two providers

- **WHEN** a user configures two providers and switches back to the first after restarting
- **THEN** the first provider's model, output token limit and configured status are restored and the key stays masked
- **AND** a connection test uses only that provider's credentials and no transcript

#### Scenario: Missing configuration

- **WHEN** the selected provider lacks a key or model
- **THEN** generation identifies the missing setting and offers a route to correct it
- **AND** local transcription and copying remain available

### Requirement: Manage prompt defaults

Users SHALL be able to create, edit, select and remove named prompt templates and choose one default for both note entry points. The initial default SHALL summarize the content of a recording.

#### Scenario: Use a saved template

- **WHEN** a user saves a nonempty template and makes it the default
- **THEN** subsequent note forms preselect it across restarts
- **AND** a one-time template override or extra instruction does not change the default

#### Scenario: Keep a usable default

- **WHEN** the user attempts to delete the current default or save a blank name or body
- **THEN** the app requires a replacement default or valid content before committing the change

### Requirement: Generate a note from a transcript

The app SHALL offer creation from Notes with a searchable source picker and from transcript detail with that source preselected. Both paths SHALL show the chosen provider and model, prompt and optional instruction before submission. Source search SHALL cover the whole local transcript collection by title or course, returning bounded choices with stable IDs.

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

### Requirement: Keep linked results

The app SHALL save each successful note independently with its source ID, provider, model, output token limit, prompt snapshot, additional instruction and creation time. Opening or copying a saved result SHALL work offline. Notes and notes linked to a transcript SHALL use separately bounded pages. Source links SHALL resolve by ID across collection pages.

#### Scenario: Revisit two notes

- **WHEN** a user generates two notes for the same recording and changes the template later
- **THEN** both notes retain their original content and generation settings after restart
- **AND** the user can navigate from each note to its source and from the source to its notes

#### Scenario: Failure preserves previous work

- **WHEN** another generation fails or returns empty text
- **THEN** the app retains the transcript and prior notes and marks the attempt failed without adding a blank note

#### Scenario: Source removed

- **WHEN** a local source is deleted after generation
- **THEN** saved notes remain readable, show that the source is unavailable and disable regeneration from that source

#### Scenario: Browse notes below a continuous transcript

- **GIVEN** a transcript with 12 linked notes and the default linked page size of 5
- **WHEN** the user pages the linked list, opens a note from the last page and returns
- **THEN** the linked list ranges are 1–5, 6–10 and 11–12 with no duplicates
- **AND** the continuous transcript and its reading position remain available and the linked list restores its page and focus

#### Scenario: Open a saved note or its source outside the visible page

- **WHEN** the user follows a saved note link or follows its source while either document is outside its corresponding page or filter
- **THEN** the correct document opens offline with its full content
- **AND** returning restores the originating view without changing the saved note snapshot
