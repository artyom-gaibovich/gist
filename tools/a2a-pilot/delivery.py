"""Git delivery from a task worktree. Run only on trusted, reviewed inputs."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time
import tomllib
import project

ROOT = Path.cwd()
LOG = None
STORE = Path.home() / "Library/Application Support/a2a-delivery"


def require(ok, reason):
    if not ok:
        raise SystemExit(reason)


def event(message):
    print(message, flush=True)
    if LOG:
        print(message, file=LOG, flush=True)


def call(*args, cwd=ROOT, capture=False, env=None):
    if not capture:
        event("→ " + " ".join(map(str, args)))
    proc = subprocess.run(args, cwd=cwd, env=env, text=True, check=True,
                          stdout=subprocess.PIPE if capture else None)
    if capture:
        return proc.stdout.rstrip("\n")


def git(*args, cwd=ROOT):
    return call("git", *args, cwd=cwd, capture=True)


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def remote(ref):
    result = git("ls-remote", "--refs", "origin", ref)
    return result.split()[0] if result else None


def github():
    url = git("remote", "get-url", "origin")
    require(url == git("remote", "get-url", "--push", "origin"), "Origin fetch/push mismatch")
    match = re.fullmatch(r"(?:git@github.com:|https://github.com/)([\w.-]+/[\w.-]+)", url)
    require(match, "Expected GitHub origin")
    name = match[1].removesuffix(".git")
    return call("gh", "repo", "view", name, "--json", "nameWithOwner", "--jq",
                ".nameWithOwner", capture=True)


def begin(args):
    require(re.fullmatch(r"[a-z0-9][a-z0-9_-]{0,62}", args.topic), "Use a short lowercase task slug")
    path = Path(LOG.name).parent / "work"
    base = git("rev-parse", "--verify", "HEAD")
    call("git", "worktree", "add", "-b", "automation/" + args.topic, path, base)
    (path.parent / "task.json").write_text(json.dumps({"base": base, "branch": "automation/" + args.topic}))
    event(f"BASE={base}\nWORK={path}")


def close_worktree():
    # Only retire a worktree we created. Never discard even ignored build products.
    marker = ROOT.parent / "task.json"
    if ROOT.name != "work" or ROOT.parent.parent != STORE or not marker.is_file():
        return
    record = json.loads(marker.read_text())
    if (git("branch", "--show-current") != record["branch"]
            or git("rev-parse", "HEAD^") != record["base"]
            or git("status", "--porcelain", "--ignored", "-uall")):
        event("RETAINED=" + str(ROOT))
        return
    call("git", "worktree", "remove", ROOT, cwd=Path(
        git("rev-parse", "--path-format=absolute", "--git-common-dir")).parent)
    event("RETIRED=" + str(ROOT))


def clean(sha, cwd=ROOT):
    require(git("rev-parse", "HEAD", cwd=cwd) == sha and
            not git("status", "--porcelain", "-uall", cwd=cwd),
            f"Unexpected changes in {cwd}. Preserved for inspection.")


def gist_version(cwd):
    desktop = cwd / "apps/desktop"
    rust = desktop / "src-tauri"
    version = json.loads((desktop / "package.json").read_text())["version"]
    require(re.fullmatch(r"\d+\.\d+\.\d+", version), "Expected a stable version")
    require(version == json.loads((rust / "tauri.conf.json").read_text())["version"]
            == tomllib.loads((rust / "Cargo.toml").read_text())["package"]["version"]
            and any(p["name"] == "gist" and p["version"] == version
                    for p in tomllib.loads((rust / "Cargo.lock").read_text())["package"]),
            "Desktop versions differ")
    return version


def project_checks(checkout, sha, config):
    """Run trusted project commands from a disposable checkout, with a separate output directory."""
    if not any(config.get(k) for k in ("checks", "build", "artifacts")):
        return
    out = Path(LOG.name).parent / sha / "artifacts"
    out.mkdir(parents=True)
    env = dict(os.environ, A2A_OUT=str(out), A2A_SHA=sha)
    for stage in ("checks", "build"):
        for command in config.get(stage, []):
            event("PROJECT_STEP=" + stage)
            call(*command, cwd=checkout, env=env)
            clean(sha, checkout)
    for name in config.get("artifacts", []):
        artifact = out / name
        require(artifact.is_file() and artifact.absolute() == artifact.resolve()
                and artifact.stat().st_size, f"Missing or unsafe artifact: {name}")
        event(f"ARTIFACT={artifact} SHA256={digest(artifact)}")


def verify(sha, desktop=False, review=None):
    # A fresh checkout excludes stale helpers, ignored outputs and the original index.
    config = project.profile()
    with tempfile.TemporaryDirectory(prefix="a2a-check-") as tmp:
        checkout = Path(tmp) / "source"
        call("git", "clone", "--local", "--no-checkout", "--quiet", ROOT, checkout)
        call("git", "checkout", "--quiet", "--detach", sha, cwd=checkout)
        clean(sha, checkout)
        if (checkout / "openspec/config.yaml").is_file():
            call("openspec", "validate", "--all", "--strict", cwd=checkout)
        project_checks(checkout, sha, config)
        if not desktop:
            clean(sha, checkout)
            return
        version = gist_version(checkout)
        app = checkout / "apps/desktop"
        env = os.environ.copy()
        env.setdefault("YT_DLP", str(Path.home() / ".local/bin/yt-dlp"))
        env.pop("CARGO_TARGET_DIR", None)
        call("bun", "install", "--frozen-lockfile", cwd=app, env=env)
        call("python3", "prepare-helpers.py", cwd=app, env=env)
        call("cargo", "test", "--locked", "--lib", "--manifest-path",
             "src-tauri/Cargo.toml", cwd=app, env=env)
        call("./package-mac.sh", cwd=app, env=env)
        if review:
            call("python3", "check-release-inputs.py", review, cwd=app)
        clean(sha, checkout)
        source = app / f"src-tauri/target/release/bundle/dmg/Gist-{version}-arm64-local.dmg"
        require(digest(source) == Path(str(source)+".sha256").read_text().split()[0],
                "Local DMG checksum mismatch")
        out = Path(LOG.name).parent / sha
        out.mkdir(exist_ok=True)
        image = out / f"Gist-{version}-arm64.dmg"
        shutil.copyfile(source, image)
        checksum = Path(str(image)+".sha256")
        checksum.write_text(f"{digest(image)}  {image.name}\n")
        call("hdiutil", "verify", image)
        call("shasum", "-a", "256", "-c", checksum.name, cwd=out)
        event(f"AD_HOC_DMG={image}\nSHA256={digest(image)}")
        return image, checksum


def deliver(args):
    branch = git("branch", "--show-current")
    require(re.fullmatch(r"automation/[a-z0-9][a-z0-9_-]{0,62}", branch)
            and git("rev-parse", "--path-format=absolute", "--git-dir") !=
            git("rev-parse", "--path-format=absolute", "--git-common-dir"),
            "Use an isolated automation/* worktree")
    start = git("rev-parse", "HEAD")
    require(re.fullmatch(r"[0-9a-f]{40}", args.base), "Provide the recorded full BASE")
    if args.resume:
        require(start == args.resume and git("rev-list", "--parents", "-1", start)
                == f"{start} {args.base}" and not args.paths and not args.message,
                "Resume requires the exact single commit and no paths or message")
        clean(start)
    else:
        require(start == args.base, "Task baseline changed")
        require(args.message and re.fullmatch(
            r"(feat|fix|docs|style|refactor|perf|test|build|ci|chore)(\([\w.-]+\))?!?: [^\n]+",
            args.message) and len(args.message) < 72, "Use a Conventional Commit subject under 72 characters")
        paths = set(args.paths)
        changed = git("status", "--porcelain=v1", "--no-renames", "-z", "-uall")
        actual = {entry[3:] for entry in changed.split("\0") if entry}
        require(paths and paths == actual, "Unlisted or missing paths: " + repr(paths ^ actual))
        for name in paths:
            p = Path(name)
            require(not p.is_absolute() and p.absolute() == p.resolve()
                    and (not p.exists() or p.is_file())
                    and not re.search(r"(^|/)(\.env[^/]*|\.git|id_rsa|id_ed25519|credentials|intention\.md)(/|$)|\.(pem|key|p12|sqlite|db|jsonl|dmg)$", name, re.I),
                    f"Refusing sensitive or unsupported path {name}")
        call("git", "--literal-pathspecs", "add", "--", *sorted(paths))
        call("git", "diff", "--cached", "--check")
        indexed = set(git("diff", "--cached", "--no-renames", "--name-only", "-z").strip("\0").split("\0"))
        require(indexed == paths, "Staged paths changed during review")
        staged = git("write-tree")
        call("git", "commit", "-m", args.message)
        require(git("rev-parse", "HEAD^{tree}") == staged, "Commit differs from reviewed index")
    sha = git("rev-parse", "HEAD")
    require(git("rev-list", "--parents", "-1", sha) == f"{sha} {args.base}", "Unexpected commit history")
    event(f"COMMIT={sha}")
    clean(sha)
    files = git("diff", "--name-only", "--no-renames", "-z", args.base, sha).split("\0")
    desktop = ((ROOT / "apps/desktop/package-mac.sh").is_file()
               and any(f.startswith("apps/desktop/") for f in files))
    verify(sha, desktop)
    clean(sha)
    if args.to == "commit":
        return
    require(git("remote", "get-url", "origin") == git("remote", "get-url", "--push", "origin"),
            "Origin fetch/push mismatch")
    ref = "refs/heads/" + branch
    previous = remote(ref)
    if previous != sha:
        require(previous is None or previous == args.base, "Remote topic branch is already in use")
        if previous is None:
            require(remote("refs/heads/" + args.into) == args.base, "Remote base changed. Reconcile and recheck.")
        else:
            require(args.to == "push", "Reconcile a multi-commit PR against its original base first")
        call("git", "push", "--no-follow-tags", "origin", f"{sha}:{ref}")
    require(remote(ref) == sha, "Remote SHA mismatch")
    event(f"PUSHED={branch}@{sha}")
    if args.to == "pr":
        repo = github()
        existing = json.loads(call("gh", "pr", "list", "-R", repo, "--head", branch,
                                   "--base", args.into, "--json", "url,headRefOid", capture=True))
        if existing:
            require(len(existing) == 1 and existing[0]["headRefOid"] == sha, "Unexpected open PR")
            url = existing[0]["url"]
        else:
            url = call("gh", "pr", "create", "-R", repo, "--head", branch, "--base", args.into,
                       "--title", git("log", "-1", "--format=%s", sha),
                       "--body", f"Candidate commit: {sha}\nBase: {args.base}", capture=True)
        require(call("gh", "pr", "view", url, "-R", repo, "--json", "headRefOid", "--jq",
                     ".headRefOid", capture=True) == sha, "PR does not point to delivered commit")
        event(f"PR={url}")
        event(f"AWAITING_OWNER={sha}")
    clean(sha)
    if args.to == "push":
        close_worktree()


def accept(args):
    """The owner authorizes a particular PR head and, optionally, a stable Gist release."""
    sha = args.sha
    require(re.fullmatch("[0-9a-f]{40}", sha), "Full accepted SHA required")
    clean(sha)
    require(args.publish or not (args.review or args.notes or args.sources),
            "Release files require explicit --publish")
    repo = github()
    pr = json.loads(call("gh", "pr", "view", str(args.pr), "-R", repo, "--json",
        "headRefOid,headRefName,baseRefOid,baseRefName,isCrossRepository,isDraft,state", capture=True))
    require(pr["headRefOid"] == sha and pr["headRefName"] == git("branch", "--show-current")
            and pr["headRefName"].startswith("automation/") and not pr["isCrossRepository"]
            and not pr["isDraft"] and pr["state"] == "OPEN", "PR differs from accepted candidate")
    base = pr["baseRefName"]
    require(base == args.into and pr["baseRefOid"] == git("rev-parse", sha+"^") and
            remote("refs/heads/"+base) == pr["baseRefOid"], "Base moved, review the new candidate")
    if args.publish:
        require(repo.lower() == "artyom-gaibovich/gist" and base == "main",
                "Stable publication is configured for Gist main only")
        require(args.review and args.notes and args.sources, "Missing release inputs")
        review = args.review.resolve()
        materials = [review / "THIRD_PARTY_NOTICES.md", review / "SHA256SUMS", args.sources]
        for p in [*materials, args.notes]:
            require(p.is_file() and not p.is_symlink() and p.stat().st_size, f"Missing input: {p}")
        require(args.sources.name.endswith((".tar.gz", ".zip")) and
                re.fullmatch(r"[a-zA-Z0-9._-]+", args.sources.name), "Use a named source archive")
        version = gist_version(ROOT)
        prior = json.loads(git("show", sha+"^:apps/desktop/package.json"))["version"]
        require(tuple(map(int, version.split("."))) > tuple(map(int, prior.split("."))),
                "Release version must advance")
        tag = "refs/tags/" + version
        link = f"https://github.com/{repo}/releases/download/{version}/Gist-{version}-arm64.dmg"
        require(link in (ROOT / "README.md").read_text() and not remote(tag),
                "Check the stable download link and unused version")
        versions = json.loads(call("gh", "release", "list", "-R", repo, "--limit", "100",
                                  "--json", "tagName", capture=True))
        require(all(r["tagName"] != version for r in versions), "Release already exists")
        pins = {p: digest(p) for p in [*materials, args.notes]}
        # Fail before merge for missing or stale helper and dependency reviews.
        with tempfile.TemporaryDirectory() as tmp:
            app = Path(tmp) / "apps/desktop"
            call("git", "clone", "--local", "--quiet", "--no-checkout", ROOT, tmp)
            call("git", "checkout", "--quiet", "--detach", sha, cwd=Path(tmp))
            clean(sha, Path(tmp))
            env = os.environ.copy()
            env.setdefault("YT_DLP", str(Path.home() / ".local/bin/yt-dlp"))
            call("python3", "prepare-helpers.py", cwd=app, env=env)
            call("python3", "check-release-inputs.py", review, cwd=app, env=env)
    event(f"ACCEPTED={sha} PR={args.pr} PUBLISH={args.publish}")
    result = json.loads(call("gh", "api", "--method", "PUT",
        f"repos/{repo}/pulls/{args.pr}/merge", "-f", f"sha={sha}", "-f", "merge_method=merge",
        capture=True))
    require(result.get("merged"), "Merge not confirmed")
    merged = result["sha"]
    event(f"MERGED={merged}")
    call("git", "fetch", "--no-tags", "origin", "refs/heads/" + base)
    require(git("rev-parse", "FETCH_HEAD") == merged and
            git("rev-parse", merged+"^{tree}") == git("rev-parse", sha+"^{tree}"),
            "Merged tree or branch tip changed. Stop before publishing.")
    if not args.publish:
        close_worktree()
        return
    image, checksum = verify(merged, True, review)
    files = [image, checksum, *materials]
    require(all(digest(p) == h for p, h in pins.items()) and not remote(tag)
            and remote("refs/heads/main") == merged, "Release inputs or remote changed")
    hashes = {p.name: digest(p) for p in files}
    event(f"DRAFT_REQUEST={version}@{merged}")
    call("gh", "release", "create", version, "-R", repo, "--draft", "--target", merged,
         "--title", "Gist " + version, "--notes-file", args.notes, *files)
    draft = json.loads(call("gh", "release", "view", version, "-R", repo,
                           "--json", "assets,isDraft,targetCommitish", capture=True))
    require(draft["isDraft"] and draft["targetCommitish"] == merged
            and {a["name"]: a["size"] for a in draft["assets"]}
            == {p.name: p.stat().st_size for p in files}, "Inspect draft uploads")
    with tempfile.TemporaryDirectory() as tmp:
        call("gh", "release", "download", version, "-R", repo, "--dir", tmp)
        require(all(digest(Path(tmp)/name) == h for name, h in hashes.items()),
                "Draft asset checksum mismatch")
    require(not remote(tag), "Tag appeared during upload")
    call("gh", "release", "edit", version, "-R", repo, "--draft=false", "--latest")
    require(remote(tag) == merged, "Verify published tag manually")
    with tempfile.TemporaryDirectory() as tmp:
        for path in (image, checksum):
            local = Path(tmp) / path.name
            call("curl", "-q", "--proto", "=https", "--proto-redir", "=https", "-fsSL",
                 "--max-time", "300", link.rsplit("/", 1)[0]+"/"+path.name, "-o", local)
            require(digest(local) == hashes[path.name], "Published asset checksum mismatch")
    event("PUBLISHED=" + link)
    close_worktree()


def main():
    global LOG
    parser = argparse.ArgumentParser(prog="pilot.sh", description=__doc__, allow_abbrev=False)
    commands = parser.add_subparsers(dest="action", required=True)
    start = commands.add_parser("begin", allow_abbrev=False)
    start.add_argument("topic")
    finish = commands.add_parser("deliver", allow_abbrev=False)
    finish.add_argument("--base", required=True)
    finish.add_argument("--to", choices=["commit", "push", "pr"], required=True)
    finish.add_argument("--into", default="main")
    finish.add_argument("-m", "--message")
    finish.add_argument("--resume", metavar="COMMIT")
    finish.add_argument("paths", nargs="*")
    approval = commands.add_parser("accept", allow_abbrev=False)
    approval.add_argument("--pr", type=int, required=True)
    approval.add_argument("--sha", required=True)
    approval.add_argument("--into", default="main")
    approval.add_argument("--publish", action="store_true")
    for option in ("review", "notes", "sources"):
        approval.add_argument("--"+option, type=Path)
    args = parser.parse_args()
    require(Path(git("rev-parse", "--show-toplevel")).resolve() == ROOT, "Start at checkout root")
    os.environ["GH_PROMPT_DISABLED"] = "1"
    os.environ["PATH"] = os.pathsep.join([str(Path.home()/".bun/bin"), str(Path.home()/".cargo/bin"),
                                         os.environ["PATH"]])
    STORE.mkdir(parents=True, exist_ok=True)
    run = Path(tempfile.mkdtemp(prefix=time.strftime("%Y%m%d-%H%M%S-"), dir=STORE))
    with (run / "delivery.log").open("x") as LOG:
        event(f"RUN={run}")
        try:
            {"begin": begin, "deliver": deliver, "accept": accept}[args.action](args)
        except (SystemExit, OSError, subprocess.CalledProcessError, ValueError, KeyError, KeyboardInterrupt) as exc:
            event(f"STOPPED={exc}")
            return 1
        event("DONE=" + args.action)
    return 0


if __name__ == "__main__":
    os.umask(0o077)
    sys.exit(main())
