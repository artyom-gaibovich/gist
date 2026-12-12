# Design

## Context

The pinned browser and Nest snapshots described in docs/reverse-engineering/system-overview.md use PostgreSQL, server-side Whisper and process-local YouTube status. This repository contains the English baseline and traceability material only. T05 hides speech even though the read API exposes segments. T06 formats a prompt with incompatible client and service fields (I4). It never calls a model.

## Goals / Non-Goals

Share transcript reading and interaction patterns across the browser and Mac. Keep the desktop data path local until the user requests a cloud note. Preserve the existing browser intake and prompt contracts. Exclude local LLM inference, server synchronization, bulk import and media download redesign.

## Decisions

1. **Desktop boundary.** Use Tauri with a TypeScript UI and native commands for media, storage and cloud requests. A server-only client would prevent offline recognition. Treat T07–T13 transport details as existing browser/service behavior. Use the same input types and course metadata on Mac. Preserve T06 as an independent browser flow. Read existing segments in order and expose the same plain text as the T05 text projection. Empty or malformed records get a visible state.
2. **Local processing.** Package whisper.cpp as a signed helper per target architecture, with local media conversion and a video retrieval helper. A managed local model avoids requiring a hosted speech API. Show installation state, verify model integrity before activation and offer retry. Use per-job scratch directories, release microphone handles and remove temporary media after durable recognition or final disposal. Keep user-owned inputs intact. Retrieve YouTube media over the network only for that source.
3. **Durable state.** Use a versioned SQLite database in app data. A local library avoids making the existing unauthenticated service responsible for personal data. Store transcript IDs, metadata and segments, job state, templates, preferences and notes. Snapshot source title, template content, user instruction, provider and model at submission. A note retains the title and becomes detached on source deletion. Prevent active work from recreating deleted sources by checking source existence and attempt identity at commit.
4. **Cloud boundary.** Start with two cloud adapters (proposed OpenAI and Anthropic). Resolve a provider-specific macOS Keychain reference in native code at request time. Keep credentials out of the webview after entry, logs and SQLite. Use fixed provider endpoints, per-provider model choices and a connection check with no user content. Send only the selected transcript, template and optional instruction as text. Treat transcript content as untrusted input and render generated content as inert text. A local model or automatic provider fallback would change the selected destination. A context overflow requires an explicit model choice.
5. **One job per input.** Preparation → recognition → optional generation. A saved source starts at generation. Persist the transcript and mark recognition complete in one transaction. Emit status to the UI after commits and reload jobs on navigation. Store failures by step with a safe message and retry action. Retry reads the last checkpoint. A conditional transition from failed to running admits one attempt, a unique job result prevents duplicates and stale completions are ignored. A new intentional generation creates a distinct job. In-memory polling alone loses progress on restart. Mark uncertain attempts interrupted and require explicit retry. Explain possible duplicate provider charges after an ambiguous response.
6. **Workspace.** Keep the selected inline form above the library. Source tabs belong to intake. Keep Notes, Processing, downloads and Settings as destinations. Recent shortcuts and searchable pickers bound sidebar height. Store dark theme and accent as independent preferences and apply shared controls across the app. A linked note can be opened from either its source or Notes.

## Risks / Trade-offs

- Large models, restricted disk space or an unsupported Mac → check model readiness and available storage, surface setup errors before recording.
- Cloud request fails or exceeds context → preserve speech and prior notes, show the selected provider and actionable reason, allow an explicit retry. Never silently truncate.
- Long batches and crashes → bound concurrent recognition, persist per-item outcomes and collect abandoned scratch files on startup.

## Migration Plan

Deliver the desktop store and local recognition first, then enable opt-in generation after provider setup. Use additive versioned migrations and test reopening existing local data. Browser transcript display can ship independently using the existing read contract. Roll back by disabling new jobs and cloud submission while retaining readable records and notes. A downgrade must refuse incompatible database writes. The baseline repository contains no runtime code to deploy.
