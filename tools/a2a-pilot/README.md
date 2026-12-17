# Start an OpenCode task from a fresh Codex chat

**[Commit, push, build and release](#delivery)**

[По-русски](README.ru.md) · [Role prompts](roles.md) · [Brief 06](../../docs/intents/06-rename-transcripts.md)

**Start with the first message below** in a new chat at the Gist root. The automated stage is planning. Live mode returns research, a draft specification and a separate review with proposed tests. Mock mode exercises transport for free using placeholder reports.

## 1. Paste into Codex

> Read tools/a2a-pilot/README.md. Orchestrate without Codex subagents. Use brief 06 and the exact inputs list in this guide. Check prerequisites and run setup if needed. Show the data selection and run only plan --mock. Share RUN and the status command as soon as possible. Check three unique sessions, hashes and the final result. Return the complete input SHA-256 and report location. Keep inputs local, leave Gist unchanged and stop before paid work.

Expect three check marks and `reports-delivered 3 requests, RUB 0.0`. A check mark confirms a saved report matches the log. Meaningful analysis needs a separate model run.

**Only if you approve sharing these files with AITunnel**, review the contents and costs in section 4. Substitute all 64 characters of the preview hash for SHA256. The following message authorizes one paid run.

> Following tools/a2a-pilot/README.md, I authorize one plan --live for brief 06 with input digest “SHA256”. Send the listed inputs and intermediate reports to deepseek-v4.1-flash via AITunnel. Allow up to three requests and an estimated budget of RUB 50 for this run with no retries. Check prices and digest. Stop on changes. Share RUN on start. Check status and the six cases in section 3. Report gaps, provider-reported cost, links and next action. No Codex subagents, project edits or implementation.

## 2. Monitor a run

The launch terminal streams events. In another terminal at the same project root repeat this command for a summary. It makes no model calls.

```sh
sh tools/a2a-pilot/pilot.sh status
```

The first line gives the run folder. The default is the most recently updated log for this project path. For a specific run, paste the full path following `RUN=` below or use ⇧⌘G in Finder.

```sh
RUN='/full/path/from/RUN'
sh tools/a2a-pilot/pilot.sh status "$RUN"
tail -n 20 -f "$RUN/events.jsonl"
```

| Event | Meaning | What to check |
| --- | --- | --- |
| `dispatch`, `task` | One A2A submission to Dagu | Task ID and state |
| `role_started`, `request_reserved` | Work started and a request may have been sent | Role and UTC time. Look for `provider_usage` in live mode |
| `report_saved` | One OpenCode session finished | Open its Markdown file. The log shows events only |
| `result`, `reports-delivered` | The client checked the returned digest | Read `03-review.md` first. Decide whether to proceed |
| `Incomplete` or `stopped` | Completion unconfirmed | Check the launch terminal, last event and charges. An interrupted request may be billable |

**Resume inspection from a fresh chat** without paying for another DeepSeek request.

> Read tools/a2a-pilot/README.md. Check only status for RUN “paste path”. Match the brief, input digest via plan without flags and mode. For live compare reports to the acceptance criteria. For mock assess only delivery. If interrupted, identify the last confirmed result and any uncertain charge. Do not redispatch or send data.

The server lasts for the command lifetime. A separately launched Terminal command can run with the chat closed. Keep Terminal open. Closing a Codex session can interrupt a command launched from it. There is no permanent dashboard or automatic recovery. Ctrl+C in tail stops watching. Ctrl+C in the launch terminal interrupts the client, which attempts `CancelTask`. A rerun starts a new task from step one.

## 3. Inspect the rename plan

```text
Codex or owner → task-plan Agent Card → SendMessage → Dagu
  01 research       ← brief + selected files
  02 specification  ← same files + 01
  03 review         ← same files + 02
GetTask → report digest → stop
```

- **01-research.md** should trace both note creation paths in `notes.rs`, `jobs.name` in `store.rs` and `collection.rs`, and React consumers. Renaming a job could change a combined note title and leave a stale standalone label. Check facts against source.
- **02-specification.md** should outline a single OpenSpec change for `desktop-workspace` and `transcription-notes`. Check stable IDs, historical metadata for 05, off-page updates, migration and rollback. This draft stays outside `openspec/changes`.
- **03-review.md** should map each example to an action, observable assertion and negative control. Investigate `REVISE`. Independently compare even a `READY FOR SPEC` report with the brief.

| Case | Expected coverage |
| --- | --- |
| 1 | Save “  Лекция 12. Машинное обучение  ”. Five source labels show the trimmed value. Titles, bodies and snapshots stay unchanged. Deliberately keep one stale label to challenge the check |
| 2 | Change only the selected ID among duplicates on page 2. Restart offline and verify date and file identity |
| 3 | Escape and Cancel restore focus and original title without writes. Blur never commits |
| 4 | UI and Rust reject blank, multiline and 256 graphemes. Allow 255 and composed emoji |
| 5 | Two Enter presses during slow save and refresh cause one write and no stale reversion |
| 6 | A missing record stays gone. A failed write keeps an editable draft with no false success |

Stop for risks to files, generation history, private data or upgrade safety. Software verifies delivery and integrity. Reviewers assess content.

## 4. Run without Codex

Use macOS on Apple Silicon, Python 3.13, OpenCode and standard macOS tools. Local checks used OpenCode 2.5.1 and Dagu 2.29.2. Run the blocks in one zsh session at the project root. On a new Mac install Python and [OpenCode](https://opencode.ai/docs/) first.

```zsh
export PATH="$HOME/.opencode/bin:$PATH"
python3 --version
opencode --version
sh tools/a2a-pilot/pilot.sh setup
sh tools/a2a-pilot/pilot.sh plan --help
```

Setup verifies SHA-256 and downloads Dagu to `~/Library/Caches/gist-a2a-pilot/2.29.2/` if needed. Runs require loopback and permission to save logs under the home directory. Mock mode disables paid requests.

**Preview brief 06**. The first file is the assignment. Others supply context. This includes local edits on disk. Preview prints paths, bytes and SHA-256 covering contents and prompts.

```zsh
brief=docs/intents
if [ -f "$brief/15-12-2026/06-rename-transcripts.md" ]; then
  brief="$brief/15-12-2026"
fi
inputs=(
  "$brief/06-rename-transcripts.md"
  "$brief/README.md"
  openspec/specs/desktop-workspace/spec.md
  openspec/specs/transcription-notes/spec.md
  apps/desktop/src-tauri/src/collection.rs
  apps/desktop/src-tauri/src/store.rs
  apps/desktop/src-tauri/src/notes.rs
  apps/desktop/src-tauri/src/lib.rs
  apps/desktop/src/App.tsx
  apps/desktop/src/Picker.tsx
  apps/desktop/src/Processing.tsx
  apps/desktop/src/Notes.tsx
)
sh tools/a2a-pilot/pilot.sh plan "${inputs[@]}"
```

**Free transport check**. Keep the word `plan`. Without it `--mock` runs the archived screenshot example.

```zsh
sh tools/a2a-pilot/pilot.sh plan --mock "${inputs[@]}"
sh tools/a2a-pilot/pilot.sh status
```

**Prepare live mode**. Check the account and public rates. Use `opencode auth login` if needed or `opencode auth switch aitunnel` to select an account. Keep credentials outside the project.

```sh
opencode auth list
sh tools/a2a-pilot/pilot.sh --price
```

Each role sends the **full selected files**, its prompt and, for steps two and three, the preceding report. The route is `aitunnel/deepseek-v4.1-flash` via `wafer/us`. Check sharing authorization, secrets, personal data and actual recordings before proceeding. Extensions cannot guarantee safety. OpenCode history may retain inputs and replies under `Task plan` titles.

At rate ceilings of RUB 12 and 120 per million input and output tokens, a context up to 1,048,576 and 2048 output tokens, the conservative estimate is RUB 38.49 for three calls. The adapter checks each request. This estimate excludes Codex. The launcher sets no hard account cap. Repeating the command incurs a fresh risk of charges.

**Paid run**. Replace SHA256 with the preview hash. A mismatch stops before sending. Never substitute a new hash automatically.

```zsh
(
  unset AITUNNEL_API_KEY
  sh tools/a2a-pilot/pilot.sh plan --live 'SHA256' "${inputs[@]}"
)
```

For a price failure, 401/403, timeout, incomplete report or missing live usage after reservation, reconcile with AITunnel before any retry. Preserve the original folder when investigating changed reports.

## 5. Reuse across projects

Keep one copy of `tools/a2a-pilot`. From another project root invoke it by absolute path. Planning has no dependency on Gist files. Here is a Python inventory service example with these files present.

```zsh
pilot="$HOME/GolandProjects/reeltext/tools/a2a-pilot/pilot.sh"
sh "$pilot" plan brief.md project.md service/inventory.py
sh "$pilot" plan --mock brief.md project.md service/inventory.py
sh "$pilot" status
```

Supply local rules in an existing README, AGENTS.md or a short context file. Use this prompt with the absolute tool location.

> Read <tool directory>/README.md. Stay in the current project root. The brief is <relative path>. Identify the route, local conventions, contracts, entry points, persistence and relevant checks. Explain a minimal file selection with the brief first. Invoke pilot.sh by absolute path for plan without flags and plan --mock. Return RUN, digest and missing evidence. No live calls, Codex subagents or project edits.

| Project-specific input | Include |
| --- | --- |
| Outcome and route | Feature scenarios and new guarantees, bug reproduction and current contract, or behavior to preserve during refactoring |
| Context | Languages, component boundaries, spec format, build and test commands, sharing restrictions |
| Acceptance | UI sizes, states and screenshots, API requests, responses, retries and side effects, or upgrade comparisons and rollback |

Use relative paths without hidden components, symlinks or `..`. Limit UTF-8 input to 180,000 bytes. Markdown, txt, YAML and the source extensions in [plan_args](run.py) are supported. Select a narrow slice in large projects. Keep restricted code local or supply an authorized sanitized brief. Other operating systems require launcher changes.

## 6. After planning

**Planning stops at review.** Give each fresh session its own [handoff assignment](roles.md#handoff), version, inputs, write scope, deliverable and stopping point.

1. Prepare the specification. A fresh reviewer checks coverage and `openspec validate --all --strict`. For a known defect reproduce the existing contract violation first.
2. For 06, create two interactive alternatives. Separate QA captures normal, boundary and error states at 1200×800 and 800×550 and checks keyboard and themes under [Gist review rules](../../docs/intents/README.md#prototype-review-before-implementation). **The owner chooses a design version before development.**
3. Give the test author only the baseline and approved interfaces in an isolated environment. The developer separately receives the contract. Stop if isolation cannot be guaranteed. Session IDs alone do not isolate files.
4. Assemble one version from independent patches. Fresh review and QA sessions examine that candidate. Require six scenario results, Rust and UI checks, SQLite comparisons, a native Mac window, screenshots and warm p95 ≤ 200 ms to visible saved state. Send defects to a fresh developer session and repeat independent verification.
5. **The owner accepts the specific build** using launch steps and evidence. Changes invalidate acceptance. Publication requires a separate decision.

## Why these files exist

The [wrapper](pilot.sh) locates verified Dagu. The [client](run.py) checks the Agent Card, submits one A2A task and polls it. The [Dagu template](workflow.yaml) orders the roles. The [adapter](experiment.py) starts fresh OpenCode sessions with tools denied, checks the model, limits calls and passes reports. A2A receives an empty start object. The local adapter already holds the data in memory. Roles require no global installation. Codex reads outcomes and handles exceptions.

Each plan dispatch leaves one folder in `~/Library/Logs/a2a-plans/` containing `events.jsonl` and up to three Markdown reports. Run files stay outside the project. There is no automatic cleanup. Capture accepted decisions in the spec before discarding completed folders in Finder. OpenCode history and Dagu cache are separate.

## Delivery

Set the endpoint once per task. For example, start a new chat in a checkout containing this tool.

> Take task 06 through a PR and a local DMG. I authorize a commit, topic branch push and PR creation. Start an isolated task worktree with pilot.sh begin. Wait for prototype approval. Separate implementation, test authorship and verification. After independent checks use deliver --to pr, verify the remote SHA and send the build and checklist. Preserve my original checkout. Stop before merging or publishing.

For a branch alone request delivery through push. After reviewing a specific build the owner can authorize both merge and publication in one decision naming the PR, exact commit and Gist version.

| Endpoint | Action |
| --- | --- |
| `commit` | Check scope, create a commit and verify it in a fresh checkout |
| `push` | Also push a topic branch and verify its remote SHA |
| `pr` | Also open or locate a GitHub PR and wait for owner acceptance |
| `accept` | Verify accepted PR head and base, merge through GitHub and check the merged tree |
| `accept --publish` | Also rebuild the Gist merge commit, stage and check release assets, publish and verify the download |

Changes under Gist's `apps/desktop/` trigger regular Rust tests, a Tauri frontend build, an ad hoc DMG and SHA-256 verification before remote delivery. Documentation and tooling skip app packaging. Git operations are reusable. Run other projects' own checks and packaging separately.

### Orchestrator procedure

Codex runs these commands. Use a trusted launcher by absolute path, including when targeting a different project. Requires Git, Python 3.13, authenticated GitHub CLI for PRs and releases and the [Gist toolchain](../../README.md#local-development) for desktop builds. Delivery is separate from planning and makes no model calls.

1. Check HEAD against the target base and record the original checkout state. Run begin at the project root and save the printed BASE and WORK values. The new branch starts from committed HEAD. Leave local changes in the original checkout.

```sh
pilot="$PWD/tools/a2a-pilot/pilot.sh"
sh "$pilot" begin rename-transcripts
```

2. Work in WORK. Review the full diff including new files and independent QA evidence. For release prepare the unused version in package.json, Cargo.toml, Cargo.lock, tauri.conf.json and the README download link. Follow the [release checklist](../../.agents/skills/desktop-build/SKILL.md#publish-a-macos-release). Use `--into` for a base other than main. This example assumes a single README change. Substitute real variables and every reviewed path including both paths of a rename.

```sh
cd "$WORK"
sh "$pilot" deliver --base "$BASE" --to pr -m 'docs: clarify installation' -- README.md
```

3. Present the full SHA, PR link, evidence, DMG location and limitations. Only after owner approval for merge run the first command below. For authorized publication run the second instead. Supply release notes, a reviewed directory containing THIRD_PARTY_NOTICES.md and SHA256SUMS and a corresponding source archive. License review and native acceptance remain part of the Gist release workflow. The command cannot establish that the submitted materials are substantively complete.

```sh
sh "$pilot" accept --pr "$PR" --sha "$ACCEPTED_SHA"
```

```sh
sh "$pilot" accept --pr "$PR" --sha "$ACCEPTED_SHA" --publish \
  --notes "$NOTES" --review "$REVIEW_DIR" --sources "$SOURCES"
```

**Monitoring and recovery.** Each invocation prints RUN. Use `tail -f "$RUN/delivery.log"` for milestones. Build output appears in the launch terminal. Logs and builds stay under `~/Library/Application Support/a2a-delivery/`, separate from planning logs. After an interrupted push or PR check remote state, then use `sh "$pilot" deliver --base "$BASE" --to pr --resume "$COMMIT"` for an unchanged candidate with the original endpoint. After a merge or draft inspect GitHub and release state first. Never automatically repeat a merge.

The tool retires its own clean worktree after a terminal push or successful acceptance. It retains worktrees containing local files, including ignored ones, or when stopping at a commit or pending PR. Branches remain. Check the original checkout against its recorded baseline. Planning reports alone cannot produce implementation, independent tests or owner decisions.
