# ReelText

An English, source-based OpenSpec baseline for one product spanning two [pinned repositories](docs/reverse-engineering/progress.md). The [macOS client](apps/desktop/) is in development. See the [desktop guide](docs/desktop/README.md) for setup and current scope. Requirements describe current behavior, including incompatible paths. They are not a change proposal.

| Capability | Scope |
|---|---|
| [Transcriptions](openspec/specs/transcriptions/spec.md) | Course library, local media, microphone and YouTube intake, stored speech, prompt preparation and shared temporary retention |
| [YouTube audio](openspec/specs/youtube-audio/spec.md) | Video or playlist to MP3, browser transfer or server save |
| [YouTube video](openspec/specs/youtube-video/spec.md) | Single video, quality preference and browser transfer |

Start with the [journeys](docs/reverse-engineering/capability-map.md) and [system overview](docs/reverse-engineering/system-overview.md). Use the [API matrix](docs/reverse-engineering/api-contract-matrix.md) and [evidence index](docs/reverse-engineering/traceability.md) to check a requirement. [Inconsistencies](docs/reverse-engineering/inconsistencies.md) distinguish contract conflicts from [gaps and runtime unknowns](docs/reverse-engineering/gaps.md).

Validation command from this directory is `openspec validate --all --strict`. The browser baseline was reviewed statically.
