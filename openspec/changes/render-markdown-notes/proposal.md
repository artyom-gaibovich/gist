# Proposal

## Why

Gist displays the Markdown in a saved lecture as literal text. Readers need to study code, formulas and diagrams offline, then copy either the exact response or a readable version without changing the saved note.

## What Changes

- Open saved notes in a continuous Preview with an outline and a separate Markdown view. Keep the original response, source link and generation details accessible.
- Render supported blocks locally. Contain wide content and fall back to source for invalid or expensive blocks. Allow only deliberately activated, validated HTTP(S) links to open outside Gist.
- Offer exact Markdown, plain text, rich text and individual code copies, with a manual path on clipboard failure.
- Derive readable excerpts for both paged note lists and map readable text to document locations for future search.
- Update factory guidance for new installations and exact matches to known factory templates. Preserve edits, deletions, defaults, pending work and history.
- Compare three interactive prototypes. **Production changes require explicit owner approval of a specific prototype.** The previous pagination approval covers a different change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `transcription-notes` gains requirements for offline reading, untrusted content, copying, readable text and factory template upgrades. Existing linked results and prompt management remain in force.

## Impact

The [design](design.md) covers the React reader and cards, local rendering assets, Rust page summaries, a narrow native link action, clipboard integration and SQLite initialization. Existing desktop workspace and processing contracts still govern page restoration, typed identities, generation and retries.

[Intent 07](../../../docs/intents/15-12-2026/07-render-markdown-notes.md) and its [review rules](../../../docs/intents/15-12-2026/README.md) define acceptance. Pagination is already delivered. Transcripts stay plain, and note bodies remain read-only. Independent titles, search UI and indexing, export, cloud rendering, regeneration and release publication are outside this change.
