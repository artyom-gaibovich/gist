# Proposal

## Why

A viewer wants to understand a long recording without playing it in full. ReelText currently prepares a prompt for manual use and hides the recognized speech on the detail page. A readable transcript and a linked note let the viewer check the summary against the source.

## What Changes

- Display and copy the full transcript. Keep prompt preparation available as a separate action.
- In the Tauri app for macOS, create a note from a saved transcription or request both outputs when adding files, recording speech or submitting a YouTube video. Use Whisper locally for recognition and a selected cloud provider for optional note generation.
- Let users manage reusable prompts, choose a default, add a one-off instruction and configure provider credentials and model. Show the destination before sending text.
- Show progress and failures for each item. Retain the transcript through provider failures and allow a targeted retry.
- Place the creation form above the library, keep source choices in that form, and support course search, recent courses and appearance settings.

## Capabilities

### New Capabilities

- `transcription-notes` — prompt templates, cloud model configuration and saved notes linked to a source.
- `desktop-processing` — local recognition, optional chained generation, progress and recovery on macOS.
- `desktop-workspace` — desktop navigation, course selection, themes and accent colors.

### Modified Capabilities

- `transcriptions` — expose stored speech for reading and copying in T05.

## Impact

The desktop client needs a durable local library, a Whisper runtime and model, media preparation, native credential storage and cloud model adapters. Existing browser records can use the current text projection. The desktop library starts locally. Server migration, account sync, local LLM inference and changes to standalone YouTube downloads are outside this proposal.
