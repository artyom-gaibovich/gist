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
