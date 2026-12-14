# Desktop Workspace Delta

## ADDED Requirements

### Requirement: Present the desktop app as Gist

The desktop app SHALL use the Gist name in its window, workspace and macOS distribution. Switching from an earlier ReelText installation SHALL preserve access to existing app data and provider credentials, subject to macOS permissions.

#### Scenario: Open a Gist disk image

- **WHEN** a user opens a current macOS disk image and runs the app it contains
- **THEN** the app bundle, window title and workspace identify it as Gist
- **AND** the app bundle displays the Gist icon

#### Scenario: Upgrade from ReelText

- **GIVEN** an existing ReelText library and configured provider
- **WHEN** the user quits ReelText and launches Gist under the same macOS account
- **THEN** existing transcripts, notes and settings are available without importing them
- **AND** Gist uses the saved provider credentials after any required macOS authorization
