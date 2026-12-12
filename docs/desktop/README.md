# ReelText для macOS

## С чего продолжить

В [apps/desktop](../../apps/desktop/) есть каркас Tauri 2 с React и TypeScript. Окно открывается с формой над пустой библиотекой. Распознавание проверено отдельно в CLI. Подключение к приложению начинается со второго этапа [плана](../../openspec/changes/add-transcription-notes/tasks.md).

### Запуск для разработчика

Из корня проекта на подготовленном Mac выполнить

```sh
source "$HOME/.cargo/env"
export PATH="$HOME/.bun/bin:$PATH"
cd apps/desktop
bun install --frozen-lockfile
bun run tauri dev
```

Для проверки без запуска окна использовать `bun run build` и `cargo check --locked --manifest-path src-tauri/Cargo.toml` из `apps/desktop`. Для проверки плана и просмотра прототипа из корня проекта выполнить

```sh
openspec status --change add-transcription-notes
openspec validate add-transcription-notes --strict
open docs/desktop/ReelText-prototype.html
```

[Автономный прототип](ReelText-prototype.html) открывается напрямую в браузере. В нём выбран вариант C. Форма расположена над библиотекой, три источника переключаются внутри неё. Демоданные, имитация ошибок и настроек действуют до перезагрузки. HTML служит визуальным образцом. Для рабочей версии нужны компоненты TypeScript и реальные команды Tauri.

- [Предложение](../../openspec/changes/add-transcription-notes/proposal.md) задаёт границы первой версии.
- [Архитектура](../../openspec/changes/add-transcription-notes/design.md) фиксирует решения и компромиссы.
- [Сценарии приёмки](../../openspec/changes/add-transcription-notes/specs/) описывают рабочее приложение. В [исходных спецификациях](../../openspec/specs/) и [карте текущих сценариев](../reverse-engineering/capability-map.md) описан веб-продукт. Исходники двух прежних приложений находятся за пределами этого репозитория.

### Запрос для следующей сессии

> Прочитай docs/desktop/README.md, изучи docs/desktop/ReelText-prototype.html и продолжи по openspec-apply-change add-transcription-notes с задачи 2.1. Выполни второй этап по порядку. Сохрани вариант C. Проверь на Mac путь от локального файла до копирования и повторного открытия после перезапуска. Используй многоязычную small с автоопределением языка, проверь русский и английский офлайн без перевода. Установка модели должна проходить из приложения без терминала. Для 2.6 проверь доступность закреплённого веб-клиента отдельно. Отмечай только проверенные задачи. В конце дай отчёт и промпт для следующей сессии.

## Что согласовано

- Приложение для Mac на Tauri. Распознавание речи выполняет локальный Whisper. Файлы и микрофон после установки модели доступны офлайн. Для получения видео YouTube нужен интернет.
- Заметки создаёт выбранный облачный LLM-провайдер. Отправка текста включается пользователем. Доступны промпт по умолчанию, свой шаблон и разовый запрос. Повтор генерации использует сохранённый текст.
- В библиотеке видны последние курсы и поиск по кодам. Начальная тема тёмно-синяя. Тема и акцент настраиваются отдельно.
- Первый проверяемый результат — локальный файл с русской речью → сохранённая транскрипция → открыть и скопировать → перезапустить и снова открыть. Далее подключить облачную заметку и проверить повтор при сбое.

## Как посмотреть сценарии в прототипе

1. Открыть «Основы композиции.mp4». Скопировать текст. Нажать «Создать заметку», добавить вопрос и открыть результат в «Обработке».
2. В «Заметках» начать новую заметку и найти другую запись по имени или коду. В «Настройки → Промпты» изменить шаблон или создать новый и назначить его основным.
3. В «Новая транскрипция → YouTube» нажать «Подставить пример», включить «Сразу создать заметку» и запустить. Дождаться смены текущего шага. Во время генерации можно открыть уже готовую транскрипцию.
4. В «Настройки → Провайдер» включить тестовый сбой и повторить запуск. Проверить доступность текста и повтор только последнего этапа. Ключ в макете имитируется. Готовые ответы иллюстративные, содержимое файлов, микрофона и сайтов прототип не читает.

## Окружение разработчика

Проверено 12 декабря 2026 на macOS 27.2.1 (arm64).

| Инструмент | Проверенная версия |
| --- | --- |
| Command Line Tools | Apple clang 15.0.0, SDK 14.4 |
| Rust | rustup 1.29.3, rustc и cargo 1.100.1, stable, цель `aarch64-apple-darwin` |
| Bun | 1.4.5 arm64 |
| CMake | 4.1.1 |
| FFmpeg и ffprobe | 9.0.2 |
| yt-dlp | 2026.03.17 (zip в `/usr/local/bin/yt-dlp`), yt-dlp-ejs 0.8.0, Deno 2.9.7 |
| OpenSpec | 2.3.0 |

На этом Mac rustup установлен с профилем minimal, без изменения настроек оболочки. Homebrew отказался устанавливать Bun из-за версии Command Line Tools. Бинарник из архива `bun-darwin-aarch64.zip` установлен в `~/.bun/bin` после сверки SHA-256 с формулой Homebrew. В новом терминале перед работой выполнить

```sh
source "$HOME/.cargo/env"
export PATH="$HOME/.bun/bin:$PATH"
rustup target list --installed
bun --version
```

Для проверки YouTube команда ниже вернула `jNQXAC9IVRw 19 webm`. Проверен разбор метаданных и выбор формата. Загрузка медиа относится к задаче 3.4. Установленная версия yt-dlp предупреждает о своём возрасте.

```sh
yt-dlp --ignore-config --no-playlist --simulate --print '%(id)s %(duration)s %(ext)s' 'https://www.youtube.com/watch?v=jNQXAC9IVRw'
```

На другом Mac сначала проверить доступность инструментов.

```sh
uname -m
xcode-select -p
which brew rustup rustc cargo bun cmake ffmpeg ffprobe yt-dlp deno whisper-cli openspec
```

Установить только отсутствующие инструменты. При отсутствии Command Line Tools начать с `xcode-select --install`. Для разработки предложен Bun, для Rust — стабильный toolchain через rustup. При первом запуске открыть новый терминал после установки Rust либо загрузить окружение Cargo. [Подготовка Tauri](https://v2.tauri.app/start/prerequisites/) · [Bun](https://bun.sh/docs/installation)

```sh
brew install oven-sh/bun/bun
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source "$HOME/.cargo/env"
rustup default stable
rustc -Vv
cargo --version
bun --version
```

Для отсутствующих инструментов обработки медиа доступны формулы Homebrew. Перед установкой проверить источник уже существующего yt-dlp, чтобы избежать двух копий. Для YouTube нужен совместимый комплект yt-dlp, yt-dlp-ejs и JS runtime, предлагается Deno. Отдельно проверить разбор доступного тестового видео. [Зависимости yt-dlp](https://github.com/yt-dlp/yt-dlp#dependencies) · [Подготовка EJS](https://github.com/yt-dlp/yt-dlp/wiki/EJS)

```sh
brew install cmake ffmpeg yt-dlp deno
ffmpeg -version
ffprobe -version
yt-dlp --version
deno --version
```

### Проверка локального Whisper

Проверка 1.2 прошла на M3 Pro с Metal. Сборка `v1.8.2` в `~/Developer/reeltext-tools/whisper.cpp` использует только системные динамические библиотеки по выводу `otool -L`. Для `ggml-small.bin` сверена сумма из `models/README.md` этого релиза. Локально вычисленный SHA-256 — `1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b`.

После сборки и загрузки модели повторить проверку из корня проекта командой `python3 docs/desktop/check-whisper.py`. Скрипт синтезирует речь голосами Milena и Samantha, конвертирует её в WAV и запускает CLI с `-l auto` дважды для каждого языка. Во втором запуске `sandbox-exec` запрещает процессу сеть. Скрипт проверяет `result.language`, текст и порядок границ `offsets`. На каждой записи в обоих режимах получены одинаковые три сегмента на языке оригинала. Границы для `ru` — 0, 4320, 8080 и 9680 мс, для `en` — 0, 2920, 7720 и 8720 мс. Смешанная речь в одной записи не проверялась.

На новом Mac разработчика собрать whisper.cpp в отдельном каталоге. Для русского и английского использовать мультиязычную модель `small` без суффикса `.en`. Сначала проверить на коротком аудио. В команде FFmpeg заменить путь к входному файлу своим. [Релиз whisper.cpp](https://github.com/ggml-org/whisper.cpp/releases/tag/v1.8.2) · [Модели](https://github.com/ggml-org/whisper.cpp/tree/master/models) · [Параметры CLI](https://github.com/ggml-org/whisper.cpp/blob/master/examples/cli/cli.cpp)

```sh
mkdir -p "$HOME/Developer/reeltext-tools"
cd "$HOME/Developer/reeltext-tools"
git clone --branch v1.8.2 --depth 1 https://github.com/ggml-org/whisper.cpp.git
cd whisper.cpp
cmake -B build -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF
cmake --build build --config Release --target whisper-cli -j 4
sh models/download-ggml-model.sh small
./build/bin/whisper-cli --help
ffmpeg -i "/путь/к/записи.m4a" -t 30 -vn -ar 16000 -ac 1 -c:a pcm_s16le sample-ru.wav
./build/bin/whisper-cli -m models/ggml-small.bin -f sample-ru.wav -l auto -oj -of sample-ru
```

Успех — в `sample-ru.json` есть русский текст и последовательные границы сегментов. Повторить запуск с отключённой сетью. В приложении по умолчанию определять язык автоматически. При выборе модели показывать состояние установки, объём и ошибку. Загружать веса отдельно в каталог данных приложения, проверять контрольную сумму по доверенному манифесту и атомарно заменять файл. Веса, записи, базы и ключи остаются вне Git.

## Предлагаемая структура и зависимости

Шаблон создан командой `bun create tauri-app desktop --template react-ts --manager bun --identifier com.reeltext.desktop --yes` из `apps/`. Повторно создавать проект не нужно. Проверены Tauri и CLI 2.13.0, React 19.3.1, TypeScript 6.0.3 и Vite 8.4.2. Разрешённые версии находятся в `bun.lock` и `src-tauri/Cargo.lock`. Остальные зависимости добавлять по мере реализации.

| Слой | Предлагаемые зависимости | Задача |
| --- | --- | --- |
| Интерфейс | React, TypeScript, Vite, `@tauri-apps/api`, `@tauri-apps/cli` 2.x для Tauri | Формы, библиотека, события задач. Стили на CSS-переменных |
| Выбор и копирование | Tauri 2 plugins dialog, clipboard-manager | Выбор пути к файлу и подтверждаемая запись текста в буфер |
| Процессы | `tauri-plugin-shell` на стороне Rust, FFmpeg, ffprobe, whisper-cli, yt-dlp с EJS и Deno | Конвертация, распознавание, получение видео |
| Микрофон | MediaRecorder в WKWebView, если проходит проверку на целевых Mac. Резервный вариант — `cpal` и `hound` | Захват аудио с системным разрешением. Проверить отказ и освобождение устройства |
| Хранение | `rusqlite` с bundled, `serde`, `serde_json`, `uuid` | Транзакции SQLite, стабильные ID, сериализация сегментов |
| Провайдеры | `reqwest` с JSON и TLS, `keyring` 3.6.3 с `apple-native` | Запросы из Rust и ключи в Keychain |
| Проверка | Rust tests, Vitest, Testing Library, Playwright | Обработка, компоненты, Chromium, WebKit и отдельная проверка собранного .app |

Пример команд для созданного проекта из `apps/desktop/`. Подключать модули по мере выполнения задач. При добавлении плагинов проверить регистрацию в Rust и минимальные разрешения в capabilities. [Tauri Shell](https://v2.tauri.app/plugin/shell/) · [Буфер обмена](https://v2.tauri.app/plugin/clipboard/) · [Keyring](https://docs.rs/keyring/3.6.3/keyring/) · [SQLite](https://github.com/rusqlite/rusqlite)

```sh
bun install
bun run tauri add dialog
bun run tauri add clipboard-manager
bun add -d vitest @testing-library/react @testing-library/user-event jsdom @playwright/test
cd src-tauri
cargo add tauri-plugin-shell@2
cargo add rusqlite --features bundled
cargo add serde --features derive
cargo add serde_json
cargo add uuid --features v4,serde
cargo add reqwest --features json
cargo add keyring@3.6.3 --features apple-native
cargo check
cd ..
bun run tauri dev
```

### Контракты и данные

- `apps/desktop/src/` содержит экраны, общие компоненты, клиент команд и подписку на события. `apps/desktop/src-tauri/src/` отвечает за библиотеку, обработку медиа, модели, обращения к провайдерам и настройки. В UI поступают ID и состояния. Большие файлы передаются по локальным путям или дескрипторам.
- Предлагаемые команды — создание задания, получение списка и состояния, повтор этапа, чтение транскрипции и заметок, сохранение шаблона, настройка провайдера и проверка соединения. Событие изменения задания несёт ID, номер попытки, этап, состояние, безопасное описание ошибки и ссылки на готовые результаты. После запуска и возврата на экран считывать снимок из БД.
- SQLite хранит транскрипции и сегменты с границами в миллисекундах, заметки, снимки промптов, задания, настройки и последние курсы. На задание приходится максимум одна новая транскрипция и одна заметка. У каждого повторного осознанного запроса на новую заметку собственный ID. При удалении исходника сохраняются текст заметки и название источника.
- Этапы — получение или подготовка → распознавание → сохранение текста → генерация заметки по выбору. У готовой записи только последний этап. Статусы — в очереди, выполняется, завершено, ошибка, прервано. В одной транзакции фиксировать результат шага и его завершение. При неопределённом исходе платного запроса повтор допускается по явному действию пользователя.
- В первой версии предлагаются OpenAI и Anthropic. В прототипе названия моделей иллюстративные. Перед подключением проверить доступные модели и лимиты выбранного аккаунта. Передавать текст, промпт и разовую инструкцию только выбранному облачному API. Сохранять ключ по провайдеру в Keychain. В журнале достаточно ID задания, длительности этапа и категории ошибки. Длинный текст, который превышает контекст, требует выбора подходящей модели. Проверку соединения выполнять без пользовательских материалов.
- В браузерной версии доступно чтение `textOnly=true`. Старый T06 подготавливает строку промпта. Для десктопного клиента предложена самостоятельная локальная библиотека. Обмен записями между сервером и Mac требует отдельного решения. Перед изменениями браузерного клиента понадобятся исходники из [описания снимков](../reverse-engineering/progress.md).

### Сборка для Mac

До распространения проверить `NSMicrophoneUsageDescription`, доступ к аудиовходу и отказ в разрешении на физическом Mac. Подготовить подписанные вспомогательные программы под поддерживаемые архитектуры, включая зависимости загрузчика. В Tauri указать `bundle.externalBin` и имена с суффиксом целевой платформы, например `whisper-cli-aarch64-apple-darwin`. Проверить динамические зависимости через `otool -L`, запуск из Finder без Homebrew в PATH, доступ к модели после перезапуска, работу без сети и очистку временного каталога каждого задания. [Apple](https://developer.apple.com/documentation/bundleresources/information-property-list/nsmicrophoneusagedescription) · [Tauri sidecars](https://v2.tauri.app/develop/sidecar/) · [Сборка .app](https://v2.tauri.app/distribute/macos-application-bundle/)

## Граница готовности

Проверены демонстрационные переходы в прототипе, окно разработки Tauri и локальный Whisper на синтетической речи. В приложении пока нет сохранения, вызова Whisper, микрофона, Keychain и облачных API.

Для получателя планируется открыть `.dmg`, перенести ReelText в «Программы» и запустить из Finder. Движок Whisper и программы обработки медиа должны входить в приложение. По текущему плану модель скачивается один раз через интерфейс. Терминал, Homebrew и установка инструментов разработки пользователю не нужны. Для локальных файлов после установки модели не нужны сеть и API-ключ.

В конфигурации заданы цели `app` и `dmg`. Дистрибутив для передачи другому человеку пока не проверен. К этапу 6 стоит дополнить проверку запуска из Finder установкой скачанного [DMG](https://v2.tauri.app/distribute/dmg/) на чистом Mac по короткой инструкции, включая [подпись Developer ID и нотариализацию](https://v2.tauri.app/distribute/sign/macos/).
