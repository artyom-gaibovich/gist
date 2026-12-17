"""Project-local policy, task lookup and explicit planning inputs."""
import hashlib
import os
from pathlib import Path
import re
import subprocess
import tomllib

ROUTES = {
    "auto": "Classify the change from its desired outcome. Use the smallest applicable route.",
    "feature": "Specify new observable behavior, dependencies and migration. Identify any UX approval needed.",
    "fix": "Reproduce a violation of the existing contract. Define a failing regression check before the fix.",
    "refactor": "Identify invariants, characterization tests and the rollback boundary. Preserve public behavior.",
    "ui": "Identify interaction and accessibility guarantees, sizes, error states and screenshot comparisons.",
    "docs": "Check the audience, commands, examples and links. Keep runtime behavior unchanged.",
}
EXTENSIONS = set(".md .txt .yaml .yml .rs .go .py .ts .tsx .js .jsx .css .java .sql .swift .kt .cs "
                 ".c .h .cpp .rb .php .vue .svelte .html .toml .json .sh .dart .scala .ex .exs".split())
LIMIT = 180000


def profile():
    """Only explicit machine-local configuration may supply executable commands."""
    name = os.getenv("A2A_PROFILE")
    if not name:
        proc = subprocess.run(["git", "config", "--local", "--get", "a2a.profile"],
                              text=True, capture_output=True)
        if proc.returncode:
            return {}
        name = proc.stdout.strip()
    path = Path(name)
    if not path.is_absolute() or not path.is_file():
        raise SystemExit("Expected an absolute path to the trusted project profile")
    data = tomllib.loads(path.read_text())
    unknown = set(data) - {"tasks", "context", "checks", "build", "artifacts"}
    if unknown:
        raise SystemExit("Unknown project settings: " + repr(unknown))
    for key, items in data.items():
        if not isinstance(items, list):
            raise SystemExit(f"Expected an array for {key}")
        for item in items:
            if key in ("checks", "build"):
                if not isinstance(item, list) or not item or not all(isinstance(s, str) and s for s in item):
                    raise SystemExit(f"Expected command argument arrays for {key}")
            elif not isinstance(item, str) or not item or Path(item).is_absolute() or ".." in Path(item).parts:
                raise SystemExit(f"Invalid relative path in {key}")
    return data


def catalog(config):
    entries = []
    for folder in config.get("tasks", ["docs/intents", "tasks", "issues"]):
        base = Path(folder)
        if base.absolute() != base.resolve():
            continue
        for p in base.rglob("*.md"):
            if (p.stem.lower().split(".")[0] not in {"readme", "intention"} and not any(part.startswith(".") or part == "archive"
                                                      for part in p.parts)
                    and p.is_file() and p.absolute() == p.resolve()):
                entries.append(p)
    return sorted(set(entries))


def resolve_task(value, config):
    if Path(value).is_file():
        return Path(value)
    matches = []
    for path in catalog(config):
        prefix = re.match(r"^(\d+)(?:[-_. ]|$)", path.stem)
        if path.stem == value or (prefix and value.isdecimal() and int(prefix[1]) == int(value)):
            matches.append(path)
    if len(matches) != 1:
        raise SystemExit(f"Expected one brief for {value!r}. Use a path. Matches: {list(map(str, matches))}")
    return matches[0]


def readable(p):
    return (not p.is_absolute() and not any(part.startswith(".") for part in p.parts)
            and p.suffix.lower() in EXTENSIONS and p.absolute() == p.resolve() and p.is_file()
            and not re.search(r"(?i)(^|[._-])(credentials?|secrets?|private[_-]?key|intention)([._-]|$)", p.name))


def inputs(args):
    config = profile() if args.command == "task" else {}
    selected, skipped, seen = [], [], set()
    total = 0

    def add(path, optional=False):
        nonlocal total
        p = Path(path)
        if p in seen:
            return
        seen.add(p)
        if not readable(p) or p.stat().st_size + total > LIMIT:
            if optional:
                skipped.append(str(p))
                return
            raise SystemExit(f"Unsafe, missing or unsupported input, or over {LIMIT} bytes: {p}")
        text = p.read_bytes().decode("utf-8")
        selected.append(dict(path=str(p), text=text))
        total += len(text.encode())

    if args.command == "plan":
        for name in args.files:
            add(name)
        return selected, total, skipped
    if args.list:
        if args.brief or args.text or args.mock or args.live is not None or args.include:
            raise SystemExit("Use task --list alone")
        for p in catalog(config):
            print(p)
        raise SystemExit(0)
    if bool(args.brief) == bool(args.text):
        raise SystemExit("Give a brief ID, a path or --text 'task description'")
    if args.text:
        total = len(args.text.encode())
        if not args.text.strip() or total > LIMIT:
            raise SystemExit("Invalid task text")
        selected.append(dict(path="<task>", text=args.text))
        parent = Path(".")
    else:
        brief = resolve_task(args.brief, config)
        add(brief)
        parent = brief.parent
    for extra in args.include:
        add(extra)
    if not args.exact:
        for extra in config.get("context", []):
            add(extra)
        for extra in (Path("AGENTS.md"), parent / "README.md"):
            if extra.is_file():
                add(extra, optional=True)
        # One hop only. Keep other work items out of this task's scope.
        others = set(catalog(config))
        for link in re.findall(r"(?<!!)\[[^\]\n]+\]\(([^)#\n]+)", selected[0]["text"]):
            if ":" in link or link.startswith("/"):
                continue
            p = Path(os.path.normpath(parent / link))
            if p not in others:
                add(p, optional=True)
    return selected, total, skipped


def topic(files):
    short = re.sub("[^a-z0-9]+", "-", Path(files[0]["path"]).stem.lower()).strip("-")[:45]
    suffix = hashlib.sha256(files[0]["text"].encode()).hexdigest()[:8]
    return (short or "task") + "-" + suffix
