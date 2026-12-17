# Start from a fresh Codex chat

[По-русски](README.ru.md) · [Skill](../../.agents/skills/a2a/SKILL.md) · [Roles](roles.md) · [Delivery](#delivery)

Open the project on `main` and invoke **$a2a**. Use a task number, relative brief path or plain description.

| Message | Outcome |
| --- | --- |
| `$a2a список` | List available briefs |
| `$a2a 02 предпросмотр` | Preview files, omissions and digest without a model call |
| `$a2a 05 mock` | Check transport locally with fixed replies |
| `$a2a 06 план` | Research, draft requirements and review them independently |
| `$a2a Fix duplicate saves through PR` | Request delivery through a pull request under project rules |
| `$a2a статус` | Inspect the latest run from this directory |
| `$a2a разбор` | Review the retrospective and recommend workflow improvements |

With no explicit endpoint the skill coordinates toward local acceptance, observing project approval points. Agree on paid use and external data sharing before dispatch. Publication needs explicit authorization. Codex manages internal workspace and Git operations.

Dagu automates three planning sessions. Codex coordinates separate OpenCode implementation, test authoring and verification when permissions and isolation allow. Delivery is a separate command. The skill maintains `retrospective.ru.md` under RUN. The planning command itself writes only the log and role reports.

## Monitor a run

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

> Read tools/a2a-pilot/README.md. Check only status for RUN “paste path”. Match the brief, input digest via the original preview and mode. For live compare reports to the acceptance criteria. For mock assess only delivery. If interrupted, identify the last confirmed result and any uncertain charge. Do not redispatch or send data.

The server lasts for the command lifetime. A separately launched Terminal command can run with the chat closed. Keep Terminal open. Closing a Codex session can interrupt a command launched from it. There is no permanent dashboard or automatic recovery. Ctrl+C in tail stops watching. Ctrl+C in the launch terminal interrupts the client, which attempts `CancelTask`. A rerun starts a new task from step one.

## Run without Codex

Use macOS on Apple Silicon, Python 3.13, OpenCode and standard macOS tools. Local checks used OpenCode 2.5.1 and Dagu 2.29.2. Run the blocks in one zsh session at the project root. On a new Mac install Python and [OpenCode](https://opencode.ai/docs/) first.

```zsh
export PATH="$HOME/.opencode/bin:$PATH"
python3 --version
opencode --version
sh tools/a2a-pilot/pilot.sh setup
sh tools/a2a-pilot/pilot.sh task --help
```

Setup verifies SHA-256 and downloads Dagu to `~/Library/Caches/gist-a2a-pilot/2.29.2/` if needed. Runs require loopback and permission to save logs under the home directory. Mock mode disables paid requests.

Choose any listed task. The number below is an example. Use `task --text 'description'` for free text. Repeat `--include path` for additional files. Use `--exact` to skip automatic context. Review files and skipped paths. Resolve duplicate IDs with a relative path. The limit is 180,000 bytes of UTF-8.

```zsh
sh tools/a2a-pilot/pilot.sh task --list
brief=02
sh tools/a2a-pilot/pilot.sh task "$brief"
sh tools/a2a-pilot/pilot.sh task "$brief" --mock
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
  sh tools/a2a-pilot/pilot.sh task "$brief" --live 'SHA256'
)
```

For a price failure, 401/403, timeout, incomplete report or missing live usage after reservation, reconcile with AITunnel before any retry. Preserve the original folder when investigating changed reports.

## Other projects

Stay in the target project root and invoke the trusted launcher by absolute path. Default task folders are `docs/intents`, `tasks` and `issues`. Optionally configure a trusted TOML file once using `git config --local a2a.profile /absolute/path/project.toml`. Adapt this Python service example. Commands run at delivery in a fresh checkout. Build scripts write artifacts to `A2A_OUT` and receive the commit through `A2A_SHA`.

```toml
tasks = ["requirements"]
context = ["contract.md"]
checks = [["python3", "-B", "-m", "unittest"]]
build = [["python3", "-B", "pack.py"]]
artifacts = ["service.zip"]
```

## Why these files exist

The [wrapper](pilot.sh) locates verified Dagu. The [client](run.py) checks the Agent Card, submits one A2A task and polls it. The [Dagu template](workflow.yaml) orders the roles. The [adapter](experiment.py) starts fresh OpenCode sessions with tools denied, checks the model, limits calls and passes reports. A2A receives an empty start object. The local adapter already holds the data in memory. Roles require no global installation. Codex reads outcomes and handles exceptions.

Each planning dispatch leaves one folder in `~/Library/Logs/a2a-plans/` containing `events.jsonl` and up to three Markdown reports. Run files stay outside the project. There is no automatic cleanup. Capture accepted decisions in the spec before discarding completed folders in Finder. OpenCode history and Dagu cache are separate.

## Delivery

Set the endpoint once per task. For example, start a new chat in a checkout containing this tool.

> Take the selected task through a PR and a local DMG. I authorize a commit, topic branch push and PR creation. Start an isolated task worktree with pilot.sh begin. Wait for prototype approval. Separate implementation, test authorship and verification. After independent checks use deliver --to pr, verify the remote SHA and send the build and checklist. Preserve my original checkout. Stop before merging or publishing.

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
sh "$pilot" begin clarify-installation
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
