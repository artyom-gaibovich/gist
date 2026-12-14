# Design

## Context

The public preview is published as ReelText. Tauri uses its bundle identifier to locate app data, while the provider module uses a separate Keychain service name.

## Goals / Non-Goals

**Goals:** Ship consistent Gist branding in the window, sidebar, Finder, and disk image. Preserve access to existing libraries and provider credentials. Document a repeatable local build and a separate public distribution workflow.

**Non-Goals:** Rename the GitHub repository, change the data schema, or select a project license on the owner's behalf.

## Decisions

- Use the generated icon for the macOS bundle and derive the README image from the same artwork.
- Keep `com.reeltext.desktop` and the existing Keychain service so a new display name alone does not move the profile or its credentials.
- Use `0.3.0` for the first Gist build, following the `0.3.0-preview.1` GitHub release. Keep historical release links and use the repository's manual DMG packaging workflow.
- Document local packaging and preview preparation in the desktop build skill.

## Risks / Trade-offs

- macOS can request microphone or Keychain permission again when the installed executable or its signature changes. Document this and recommend quitting the older app and backing up its profile before switching.
- An ad hoc DMG is available for local verification. Preview distribution requires verifying the dependency materials and recording the installation checks actually performed.
