---
name: release-notes
description: >-
  Generate GitHub release notes / a changelog for a project by diffing a base ref
  against origin/main. Use when the user runs /release-notes (optionally a
  project name and/or a base tag) or asks for a changelog / release notes for an
  upcoming or specific version. Works on the current repository or on a workspace
  of sibling repos (picks one project first). With a tag argument that tag is the
  comparison base; with no tag the base is the repo's latest published (non
  pre-release) GitHub release. A second tag is the head, for notes of a release
  that already exists. Output is copy-pasteable English markdown; it never
  creates or publishes a release.
argument-hint: "[project] [base-tag] [head-tag]"
license: MIT
---

# Release notes

Produce release notes for a project by comparing a **base** ref against
**`origin/main`**, classifying every change, and rendering the house format
below. This skill is **read-only**: it writes markdown to the chat and creates,
tags and publishes nothing. It hardcodes no repository, org, or taxonomy; it
detects those, with optional overrides from a `## Releasing` section in the
project's `CLAUDE.md` / `AGENTS.md`.

## 0. Resolve the target repo

Decide which repository these notes cover; `<dir>` is that repo's directory and
`<slug>` its `owner/name` on GitHub. Run **every** git command with
`git -C <dir> ...` and **every** GitHub command with `--repo <slug>`.

1. **Single repo**: if the current directory is inside a git repo
   (`git rev-parse --show-toplevel` succeeds) and it has an `origin`, that is the
   target; `<dir>` is its toplevel. Any argument is then the base tag, **unless**
   the first argument names a sibling folder (then treat it as a workspace).
2. **Sibling-repo workspace**: if the current directory is not itself a repo (or
   the first argument names a sibling), discover the **candidate repos**
   dynamically, never hardcoded: every direct subdirectory of the workspace (the
   current directory, or the parent of the repo toplevel when step 1 sent you
   here) whose own toplevel is that subdirectory and that has an `origin`
   remote (optionally narrowed by an org filter or folder list from `## Releasing`).
   ```bash
   setopt null_glob 2>/dev/null   # zsh: no error when the workspace has no subdirectories
   ws=$(git rev-parse --show-toplevel 2>/dev/null) && ws=$(dirname "$ws") || ws=$(pwd -P)
   for sub in "$ws"/*/; do
       sub=$(cd "$sub" && pwd -P)
       [ "$(git -C "$sub" rev-parse --show-toplevel 2>/dev/null)" = "$sub" ] || continue
       slug=$(git -C "$sub" remote get-url origin 2>/dev/null | sed -E 's#^(ssh://git@github.com/|git@github.com:|https://github.com/)##; s/\.git$//')
       [ -n "$slug" ] && echo "$(basename "$sub")  ->  $slug"
   done
   ```
   If the first argument matches a candidate folder name, that is the
   **`<project>`** and `<dir>` is that folder; the remaining token (if any) is
   the base tag. Otherwise show the candidates and **ask which single project**
   to target. Never generate notes for more than one project in a run.
3. **Derive the slug** from the target's remote:
   ```bash
   git -C <dir> remote get-url origin | sed -E 's#^(ssh://git@github.com/|git@github.com:|https://github.com/)##; s/\.git$//'
   ```

## 1. Resolve the comparison range

Refresh tags and read the latest published release:

```bash
git -C <dir> fetch origin --tags --prune
gh release view --repo <slug> --json tagName -q .tagName 2>/dev/null || echo '(none published yet)'
```

1. **Head** is `origin/main`. When the default branch is not `main` (see
   `## Releasing`, or `gh repo view <slug> --json defaultBranchRef -q .defaultBranchRef.name`), read that
   branch for `main` everywhere in this skill. A given head tag replaces
   `origin/main` everywhere, also in the compare link.
2. **Base**: a given base tag (verify with `git -C <dir> rev-parse "<base>"`;
   stop if it does not resolve). Otherwise the **latest published release**
   (GitHub's "Latest", pre-releases excluded). If none exists, this is the first
   release: the notes cover the whole history, so use `origin/main` instead of
   `<base>..origin/main` for every `log` in this skill and the empty tree
   (`git -C <dir> hash-object -t tree /dev/null`) as `<base>` for every `diff`,
   and say so. The compare link becomes
   `https://github.com/<slug>/commits/main`.
3. If base and `origin/main` point at the same commit, say there are no changes
   and stop.

## 2. Gather the diff

Run against `<base>..origin/main`:

```bash
git -C <dir> log --oneline --no-merges <base>..origin/main   # commit subjects
git -C <dir> diff --name-status <base>..origin/main          # added/removed/modified files
git -C <dir> diff --stat <base>..origin/main                 # scale
```

Read the actual diff wherever a subject is ambiguous
(`git -C <dir> show <hash>`), and confirm structural claims from file status
rather than messages alone.

### Breaking-change pass

A change is breaking when a user or an integration has to act on it: adjust
code, a config or a habit. That covers a removed or renamed export, endpoint,
command, prop, param or response field, a public type that can now return
something new (such as `null`), a screen or setting that is gone (also on one
platform), and a default that changes what existing users get. Subjects rarely
say so, so run this pass every time, whatever the commit types:

```bash
git -C <dir> diff -M --diff-filter=DR --name-status <base>..origin/main -- <public paths>
git -C <dir> diff <base>..origin/main -- <public paths>
git -C <dir> log -i -E --grep='remove|drop|rename|no longer|instead of|default|deprecat' --format='%h %s' <base>..origin/main
```

`<public paths>` is what the project declares as public in `## Releasing`
(packages, contracts, tool or command names). Without that, use the package
entry points, exported type files and route or command definitions. Write the
paths out in each command; a shell variable holding several paths stays one
word in zsh and silently matches nothing. Every
candidate the pass finds gets a verdict (breaking or not, with a reason) in the
bullets after the block (step 6), so a missed one is visible.

A bump of a dependency the same owner maintains (an own library, a shared
core) can bring changes users see. Read the release notes of the versions the
range moves across (`gh release view <tag> --repo <dependency-slug>`) and take
over what the users of this project notice, in this project's words, under the
section it belongs in. Take its features and removals; take its fixes only
when users of this project ran into the bug. Leave out what only matters to the
dependency's own users. A bump across many releases does not get more room
than the cap of step 4 allows.

When the repo has user documentation (a guide, docs site or help pages), read
its diff over the range as well. It describes new behavior from the reader's
side and gives better wording than commit subjects such as "plainer wording"
or "again", which lean on context you only see per commit.

## 3. Fold follow-ups on work introduced in this range

Release notes describe the state at `origin/main` relative to the state at
`<base>`, not the commit history. A feature added after `<base>` and then
tuned, fixed or restyled before release is still just that feature: the reader
never saw it behave differently, so those follow-up commits are **not** fixes,
performance work or style changes. Fold them before classifying.

Detect what already existed at the base, then check which files each commit
touches:

```bash
git -C <dir> ls-tree -r --name-only <base> > <scratchpad>/base-files
git -C <dir> diff -M --name-status <base>..origin/main | awk '$1 ~ /^R/ {print $3}' >> <scratchpad>/base-files
git -C <dir> log --name-only --format='@@%h %s' <base>..origin/main
```

The second line adds the new path of every file that moved in the range: a
moved file existed at the base, so a fix to it is no fix on new work.

For every `fix`, `perf`, `style` or `refactor` commit:

- All touched files absent from `base-files`: the commit only touches new
  work. **Drop it silently.** If it changes
  what the feature does, the feature's line describes the final behavior.
- Some touched files existed at the base: keep only the part that affects
  pre-existing behavior as a separate entry; inspect the diff to split it.
- The file test misses a feature built into files that already existed, and a
  scope such as `server` or `client` is too broad to match on. Compare every
  fix against the `feat` subjects of the range as well. When a fix is about
  behavior one of them introduced, fold it into that feature. Check with
  `git -C <dir> grep -il '<identifier>' <base>` whether the thing it fixes
  existed at the base (`wakeup`, `Monitor`, a component name); no match means
  it is new work.
- A fix that restores behavior a refactor in this range broke is dropped: at
  the base the behavior worked, so the reader sees no change. Subjects with
  "again", "as main did" or "as it always did" point at one. The file test
  fails here, because a split file is no rename to `diff -M`; check the
  refactor's merge or branch instead.
- Unsure whether a commit touches pre-existing behavior: read the diff
  (`git -C <dir> show <hash>`), do not guess.

Also apply the same "final state" reading to features themselves:

- A feature (or component/module/file) added and removed again within the range
  is omitted entirely.
- A feature added and then renamed within the range is listed once, under its
  final name.
- A `!` marker or `BREAKING CHANGE:` footer on something that did not exist at
  the base is not breaking; treat the entry as part of the new feature.
- A fix to a feature that **did** exist at the base stays a fix, even when that
  feature was also extended in this range.

Keep a count of folded commits per feature for step 6.

## 4. Classify

Assume **Conventional Commits**. A squashed subject often concatenates several
`type(scope): ...` entries on one line: split them first, then **dedupe**
identical entries across commits.

Select before you write. Put every remaining entry in a table in your
scratchpad (`hash | area | section | keep, fold or drop | reason`) and write no
sentence until it is complete; it makes the folding and the cap checkable.

Map each entry to a section:

| Signal | Section |
|---|---|
| `!` after type (`feat!:`, `fix!:`), a `BREAKING CHANGE:` footer, or a candidate the breaking-change pass (step 2) judged breaking | **⚠️ Breaking changes** |
| An added component/module/public file/package | **✨ New components** (noun adapts, see step 5) |
| `feat(scope): ...` adding features, props, slots, methods, behavior | **🚀 Features** (grouped by scope/area) |
| Any entry about a11y (accessibility, aria, role, keyboard, focus, roving tabindex, screen reader) | **♿ Accessibility** |
| `fix: ...` | **🐛 Fixes** |
| A fix that closes a security hole: path traversal, injection, auth or token handling, SSRF, file permissions, a timing leak | **🔒 Security** |
| `perf: ...` | **⚡ Performance** |
| `style(...)`, styling/token/`.scss`- or `.css`-only changes | **🎨 Styles** |

Rules:
- An a11y-flavored `feat` goes under **Accessibility**, not Features.
- A fix that matches both Fixes and Security goes under **Security**.
- **Fixes** holds behavior that was broken. A `fix:` commit that reorders a
  list, regroups a menu or changes a default is a change and goes under
  Features; one that only gives an icon or color its due goes under Styles.
- Leave out what the reader cannot notice or use: logging, telemetry, log
  retention, test helpers, lint and internal refactors, also when the commit
  is a `fix:`.
- Omit pure docs/examples/test/CI/dep-bump churn unless user-facing. A notable
  dependency or maintenance line a repo does want goes under `## 🧹 Chores` as a
  single line, never as a bare `### Chores`.
- Lead **Breaking changes** with the highest-impact items (removed public API /
  components first); state the migration as a short follow-up sentence.
- Group **Features** by scope (e.g. **Tables**, **Forms**) when there are
  several; a short flat list is fine for a small release.
- A project may add or rename domain sections (e.g. **📊 Statistics**) via its
  `## Releasing` notes; use those and drop generic sections that do not fit.
- **At most five entries per area.** Past that, merge small changes in one
  area into one entry ("The palette, the menu and the shortcuts list follow
  the focus.") and drop the ones fewest readers notice. Breaking changes and
  Security are never capped. A reader scans a release; they do not study it.

## 5. Render

Output **one fenced ` ```markdown ` code block** (copy-pasteable), in
**English**, using only the sections that have content, in this order:

````markdown
> Pre-release. Install the `next` / `@<version>` build.
> <one-sentence summary of the release's theme>. **Contains breaking changes** (see below).

## ⚠️ Breaking changes

- **<Area>** <what changed>. <Migration in one sentence>.

## ✨ New components

<!-- noun adapts to the repo: "New components" | "New packages" | "New modules" -->
- **`ThingX`** <one-line purpose as a predicate>.

## 🚀 Features

**<Area, e.g. Tables>**
- <change>.

## ♿ Accessibility

- **<Component or group>** now <change>.

## 🐛 Fixes

- <thing> no longer <symptom>.

## 🔒 Security

- <what could happen before> no longer can.

## ⚡ Performance

- <change>.

## 🎨 Styles

- <change>.

**Full Changelog:** https://github.com/<slug>/compare/<base>...main
````

The emoji house format holds in every repo, so releases read alike across
projects:

- Every `##` header starts with its house emoji (`⚠️`, `✨`, `🚀`, `♿`, `🐛`,
  `🔒`, `⚡`, `🎨`, `🧹`); the noun after it adapts to the repo's domain
  (`New components` for a component library, `New packages` for a package
  workspace, `New modules` otherwise).
- Headers follow the template word for word, also in a repo whose earlier
  releases used others (`## ⚠️ Breaking`, `## ✨ Features`, `What's Changed`,
  `### Fixed`).
- No PR or commit numbers (`(#26)`, `(#5389625)`) unless the repo's own emoji
  releases carry them. Rewrite each commit subject as a complete sentence
  instead of copying it (`feat(form): add ...`).
- No em dashes or en dashes, also not between a name and its description. Use
  commas, parentheses or separate sentences instead.
- Build the compare link from the slug and refs, with the branch name (`main`)
  as head, because GitHub does not resolve `origin/main`. When preparing notes
  for a tag that already exists, use that tag instead. Drop the pre-release
  banner and the breaking-changes mention when they do not apply.

### Writing the entries

Write for someone who used the previous release. Each entry says what they will
notice and what changed, in as few words as that takes. Read every clause and
ask whether the reader loses anything without it; if not, cut it. That goes
for the obvious why ("so a person can try several options"), hover details and
a walk through where every part of a redesign now sits.

- **A fix names the symptom.** "`<thing>` no longer `<symptom>`", one
  sentence. A fix without its symptom reads as a feature ("Delete removes a
  line you pressed"). Cut side details of the symptom (how it looked, that
  nothing showed it) and how the code solved it.
- **No mechanism unless it is public API.** Internal names (a token list, a
  listener, a frame, a rate limit bucket) stay out. Describe the effect the
  reader sees: no crash, less memory, a faster scroll. A prop, type, function or
  setting the reader uses is not internal and keeps its name.
- **One change per entry.** Do not join unrelated fixes with "and". A cleanup
  without a visible effect is dropped, or several of them become one line
  ("The machine frees what a disconnected client held on to.").
- **The summary line adds something.** One sentence on one `>` line that
  names at most three headline changes, by what the reader gets. A release
  with one or two entries has no theme; drop the summary there instead of
  repeating the entry.
- **Your words, not the subject's.** Commit subjects have their own voice
  ("hears", "on its day", "lets go of"). Do not carry it over; write the
  sentence a native speaker of American English would.

| Before | After |
|---|---|
| A list with a `separatorAfter` item scrolled 4px sideways, with no bar to show it. The line now runs to both edges of the popup and the list only scrolls up and down. | A list with a `separatorAfter` item no longer scrolls sideways. |
| The stack stops every timer while the pointer or the keyboard focus is on it. Each toast gets the time it had left once the person moves away, and the countdown ring stands still with it. | Hovering or focusing the stack pauses every toast timer, countdown ring included, until the pointer or focus leaves. |
| A tab drag ends when its window closes, and a login port and a save nobody waits for are closed. | Closing a window during a tab drag no longer leaves the drag running. |
| A direct connection survives a frame that is no JSON. | A direct connection no longer drops on a malformed message. |
| The file watcher stops collecting changed paths past its limit, so a build that writes a million files holds none of them. | The file watcher no longer runs out of memory when a build writes millions of files. |
| A pull request watch of a closed project ends on its day. | A pull request watch now ends after seven days, even when its project is closed. |

## 6. After the block

Below the code block, add short bullets in the user's language: the resolved
range (`<base> -> origin/main` for `<slug>`), every candidate of the
breaking-change pass with its verdict and reason, and how many follow-up
commits were folded into which features (step 3, so the user can verify). Do
**not** create the release.

## Related skills

- **`release`** cuts the actual GitHub release from a bump keyword. It reuses
  step 0 and steps 2 to 5 of this skill for the changelog, so keep the two in
  sync when either changes.
- **`unslop`** makes a final pass over the prose in the notes before they ship.
  The house emoji are the format, not decoration, so that pass leaves them in
  the headers.
