# Proposal

## Why

Gist gives the macOS app a short name that reflects its purpose of turning recordings into text and notes. People upgrading from ReelText should keep access to their work.

## What Changes

- Present the Gist name and icon in the desktop app and macOS package.
- Keep existing app data and provider credentials associated with the renamed app.
- Update the README with release links, local setup, and the project's license status. Document the local and public build workflows in a project skill.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `desktop-workspace` uses the Gist product identity and supports upgrading from ReelText.

## Impact

The Tauri and frontend metadata, installer, icons, package names, and desktop documentation change. Historical releases remain on the existing GitHub repository. Publishing a new public DMG depends on redistribution review and documented installation checks.
