# ReelText

[![Tauri](https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white)](https://tauri.app/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Rust](https://img.shields.io/badge/Rust-stable-000000?logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![SQLite](https://img.shields.io/badge/SQLite-local_storage-003B57?logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Whisper](https://img.shields.io/badge/Whisper.cpp-local_speech-7C3AED)](https://github.com/ggerganov/whisper.cpp)


## Установка на Mac

Нужны Apple Silicon и macOS 15 или новее. Текущий DMG предназначен для локального тестирования на Mac сборки. Подпись ad hoc, без Developer ID и нотариализации. Публичный установщик этой сборки на GitHub не опубликован.

1. Откройте `ReelText-0.1.0-arm64-local.dmg` в Finder. На машине сборки образ лежит в `apps/desktop/src-tauri/target/release/bundle/dmg/`.
2. Перетащите **ReelText** в **Applications**. Для установки только себе можно вместо этого дважды нажать **Install.command** в образе. Откроется окно Терминала, вводить команды не нужно. Скрипт проверяет подпись и копирует приложение в `~/Applications`, если там ещё нет ReelText. Выберите один способ установки.
3. Извлеките образ. Откройте установленный ReelText из Finder. Если macOS блокирует запуск, не отключайте защиту. Для передачи на другой Mac нужна проверенная сборка с Developer ID.
4. В «Новая транскрипция» оставьте **Whisper small** и нажмите **Скачать модель** (488 МБ). После сообщения «Работает офлайн» выберите файл или микрофон, укажите курс и теги. Для микрофона разрешите запись в macOS. Язык определяется автоматически.

Whisper, FFmpeg, ffprobe, yt-dlp с EJS и Deno входят в приложение. Сеть нужна для установки моделей через интерфейс, получения видео и выбранных облачных функций. Для локальной расшифровки ключ API не нужен. Если хотите отправить текст, проверьте провайдера и модель перед созданием заметки.

Перед обновлением завершите ReelText через ⌘Q и сохраните копию `~/Library/Application Support/com.reeltext.desktop/`. Замените приложение через Finder. [Первый запуск, настройка провайдера и сборка DMG](docs/desktop/README.md).

## Project overview

An English, source-based OpenSpec baseline for one product spanning two [pinned repositories](docs/reverse-engineering/progress.md). The [macOS client](apps/desktop/) is in development and uses local Whisper recognition, SQLite storage and FFmpeg media conversion. See the [desktop guide](docs/desktop/README.md) for setup and current scope. Requirements describe current behavior, including incompatible paths. They are not a change proposal.

| Capability | Scope |
|---|---|
| [Transcriptions](openspec/specs/transcriptions/spec.md) | Course library, local media, microphone and YouTube intake, stored speech, prompt preparation and shared temporary retention |
| [YouTube audio](openspec/specs/youtube-audio/spec.md) | Video or playlist to MP3, browser transfer or server save |
| [YouTube video](openspec/specs/youtube-video/spec.md) | Single video, quality preference and browser transfer |

Start with the [journeys](docs/reverse-engineering/capability-map.md) and [system overview](docs/reverse-engineering/system-overview.md). Use the [API matrix](docs/reverse-engineering/api-contract-matrix.md) and [evidence index](docs/reverse-engineering/traceability.md) to check a requirement. [Inconsistencies](docs/reverse-engineering/inconsistencies.md) distinguish contract conflicts from [gaps and runtime unknowns](docs/reverse-engineering/gaps.md).

Validation command from this directory is `openspec validate --all --strict`. The browser baseline was reviewed statically.

## Built with

| Area | Technologies |
|---|---|
| Desktop shell | [Tauri 2](https://tauri.app/) · [Rust](https://www.rust-lang.org/) |
| Interface | [React 19](https://react.dev/) · [TypeScript](https://www.typescriptlang.org/) · [Vite](https://vite.dev/) |
| Local processing | [whisper.cpp](https://github.com/ggerganov/whisper.cpp) · [FFmpeg](https://ffmpeg.org/) · [SQLite](https://www.sqlite.org/) |
| Product specification | [OpenSpec](https://openspec.dev/) |

## Project skills

[OpenSpec](https://openspec.dev/) keeps the product requirements and implementation tasks together. The repository also includes workflows for [commits](.agents/skills/git-commit/SKILL.md), [release notes](.agents/skills/release-notes/SKILL.md) and [releases](.agents/skills/release/SKILL.md).
