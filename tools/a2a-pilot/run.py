"""Ephemeral loopback Dagu + OpenCode experiment for macOS."""
import argparse
import project
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timezone, timedelta
from experiment import Lab, Plan, server, require, encode, quote

HERE = Path(__file__).resolve().parent
IMAGE = HERE / "fixture.png"
LOGS = Path.home() / "Library/Logs/a2a-plans"
PROJECT = hashlib.sha256(os.fsencode(Path.cwd())).hexdigest()[:12]


def run(root, lab, save):
    endpoint = "/a2a/agents/" + lab.agent
    home = root / "engine"
    dags = home / "dags"
    (dags / "a2a").mkdir(parents=True)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    password = secrets.token_hex(24) + "Az7!"
    (home / "secret").write_text(password)
    (home / "config.yaml").write_text(f"""host: 127.0.0.1
port: {port}
public_url: http://127.0.0.1:{port}
check_updates: false
coordinator:
  enabled: false
auth:
  mode: builtin
  builtin:
    initial_admin:
      username: labowner
      password_file: {home}/secret
a2a:
  enabled: true
paths:
  dags_dir: {dags}
  a2a_dir: {dags}/a2a
""")
    template = (HERE / "workflow.yaml").read_text().replace("@LOCAL@", lab.url)
    for i, role in enumerate(lab.roles):
        template = template.replace(f"@ROLE{i}@", role)
    (dags / f"{lab.agent}.yaml").write_text(template.replace("@DESCRIPTION@", lab.description))
    (dags / "a2a" / f"{lab.agent}.yaml").write_text(f"dag: {lab.agent}\nname: {lab.description}\n")
    env = {"HOME": str(root), "DAGU_HOME":str(home), "PATH":os.environ["PATH"]}

    def call(path, body=None, token=None):
        headers = {"Content-Type":"application/json","A2A-Version":"1.0"}
        if token:
            headers["Authorization"] = "Bearer " + token
        conn = http.client.HTTPConnection("127.0.0.1",port,timeout=10)
        try:
            conn.request("GET" if body is None else "POST", path,
                         None if body is None else encode(body).encode(),headers)
            res = conn.getresponse()
            require(res.status in (200,201), f"Dagu HTTP {res.status}")
            return json.loads(res.read())
        finally:
            conn.close()

    subprocess.run(["dagu","validate",str(dags/"a2a")],cwd=root,env=env,check=True)
    with (root/"dagu.log").open("w") as log:
        proc = subprocess.Popen(["dagu","start-all"],cwd=root,env=env,stdout=log,stderr=log)
    task_id = None
    def rpc(method,params):
        payload = {"jsonrpc":"2.0","id":secrets.token_hex(6),"method":method,"params":params}
        r = call(endpoint,payload,key)
        require("result" in r, "Dagu RPC error " + str(r.get("error",{}).get("code")))
        return r["result"]
    try:
        for i in range(60):
            require(proc.poll() is None, "Dagu stopped during startup")
            try:
                token = call("/api/v1/auth/login",dict(username="labowner",password=password))["token"]
                break
            except ConnectionRefusedError:
                time.sleep(.25)
        else:
            raise ValueError("Dagu startup timeout")
        key = call("/api/v1/api-keys", {"name":"lab","role":"operator","allowedSurfaces":["a2a"],
            "attributionClass":"service_account","serviceAccountName":"pilot-agent",
            "workspaceAccess":{"all":True,"grants":[]},"expiresAt":(
                datetime.now(timezone.utc)+timedelta(hours=1)).isoformat()},token)["key"]
        card = call(endpoint+"/.well-known/agent-card.json", token=key)
        require(any(it["url"]==f"http://127.0.0.1:{port}"+endpoint and
                    it["protocolVersion"]=="1.0" and it["protocolBinding"]=="JSONRPC"
                    for it in card["supportedInterfaces"]), "Unexpected card")
        mid = secrets.token_hex(12)
        save("dispatch", {"agent":lab.agent,"messageId":mid})
        task = rpc("SendMessage", {"message":{"messageId":mid,"role":"ROLE_USER",
                      "parts":[{"data":{}}]},"configuration":{"returnImmediately":True}})["task"]
        task_id = task["id"]
        deadline = time.monotonic()+375
        last = None
        while True:
            state = task["status"]["state"]
            if state != last:
                save("task",{"id":task_id,"state":state})
                last = state
            if state not in ("TASK_STATE_SUBMITTED","TASK_STATE_WORKING"):
                break
            require(time.monotonic()<deadline, "Workflow timeout")
            time.sleep(.6)
            task = rpc("GetTask",{"id":task_id})
        task_id = None
        require(not lab.error, lab.error or "Pilot error")
        require(state=="TASK_STATE_COMPLETED" and len(lab.results)==3, "Incomplete workflow")
        data = task["artifacts"][0]["parts"][0]["data"]
        digest = hashlib.sha256(encode(lab.candidate).encode()).hexdigest()
        require(data.get("verification") == lab.verdict and data.get("digest") == digest,
                "Missing or inconsistent verification")
        save("result",dict(data,**{"requests":len(lab.requests),
             "rub":round(sum(float(r.get("cost_rub",0)) for r in lab.requests.values()),9)}))
    finally:
        if task_id:
            try:
                rpc("CancelTask",{"id":task_id})
            except Exception:
                pass
        proc.terminate()
        proc.wait(timeout=25)


def plan_args():
    command = sys.argv[1]
    parser = argparse.ArgumentParser(prog="pilot.sh " + command, allow_abbrev=False,
        description="Preview the inputs. No dispatch without --mock or --live SHA256.")
    parser.set_defaults(command=command)
    if command == "task":
        parser.add_argument("brief", nargs="?", help="Unique number, filename stem or relative path")
        parser.add_argument("--list", action="store_true", help="List local briefs")
        parser.add_argument("--text", help="Inline assignment instead of a file")
        parser.add_argument("--include", action="append", default=[], metavar="FILE")
        parser.add_argument("--exact", action="store_true", help="Skip automatic context")
        parser.add_argument("--route", choices=project.ROUTES, default="auto")
    else:
        parser.add_argument("files", nargs="+", help="Brief followed by explicit context files")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--mock", action="store_true", help="Three local OpenCode sessions with fixed replies")
    mode.add_argument("--live", metavar="SHA256", help="Send reviewed inputs to AITunnel, up to 3 paid calls")
    args = parser.parse_args(sys.argv[2:])
    sections = re.split(r"^## (\w+)\n", (HERE/"roles.md").read_text(), flags=re.M)
    prompts = dict(zip(sections[1::2], sections[2::2]))
    files, total, skipped = project.inputs(args)
    packet = dict(files=files, instructions={k: prompts[k].strip() for k in ("common", *Plan.roles)})
    if command == "task":
        packet["instructions"]["common"] += "\n" + project.ROUTES[args.route]
    digest = hashlib.sha256(encode(packet).encode()).hexdigest()
    manifest = dict(sha256=digest, files=[f["path"] for f in files], bytes=total)
    if command == "task":
        manifest.update(route=args.route, topic=project.topic(files), skipped=skipped)
    print(encode(manifest), flush=True)
    if args.live is None and not args.mock:
        return
    if args.live is not None and args.live != digest:
        parser.error("Input or prompts changed. Preview again before sending.")
    LOGS.mkdir(parents=True, exist_ok=True)
    prefix = PROJECT + ("-live-" if args.live else "-mock-") + time.strftime("%Y%m%d-%H%M%S-")
    folder = Path(tempfile.mkdtemp(prefix=prefix, dir=LOGS))
    args.report = folder / "events.jsonl"
    print(f"RUN={folder}", flush=True)
    return execute(args, packet, manifest)


def status():
    parser = argparse.ArgumentParser(prog="pilot.sh status")
    parser.add_argument("run", nargs="?", type=Path, help="RUN path, default is the latest plan in this project")
    folder = parser.parse_args(sys.argv[2:]).run
    if folder is None:
        log = max(LOGS.glob(f"{PROJECT}-*/events.jsonl"), key=lambda p: p.stat().st_mtime_ns, default=None)
        if not log:
            parser.error("No planning runs yet")
        folder = log.parent
    if folder.resolve().parent != LOGS.resolve() or not (folder / "events.jsonl").is_file():
        parser.error("Use the full RUN path from the planning command")
    print(folder)
    lines = (folder / "events.jsonl").read_text().splitlines(keepends=True)
    events = [json.loads(line) for line in lines if line.endswith("\n")]
    if not events:
        return
    print(events[0]["mode"], events[0]["files"][0], events[0]["sha256"])
    if "topic" in events[0]:
        print("Topic", events[0]["topic"], "route", events[0]["route"])
    reports = {}
    for event in events:
        kind = event["event"]
        if kind == "report_saved":
            expected = f"{Plan.roles.index(event['role'])+1:02}-{event['role']}.md"
            require(event["path"] == expected, "Unexpected report name")
            path = folder / event["path"]
            if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != event["sha256"]:
                raise SystemExit(f"Missing or changed report: {path.name}")
            reports[path.name] = event["sha256"]
            print("  ✓", path.name, event["session"])
        elif kind == "role_started":
            print(event["utc"][:19], "UTC", event["role"])
        elif kind == "provider_usage":
            print("  RUB", event["cost_rub"])
    last = events[-1]
    if last["event"] == "result":
        if len(reports) != 3 or hashlib.sha256(encode(reports).encode()).hexdigest() != last["digest"]:
            raise SystemExit("Incomplete or inconsistent reports")
        print(last["verification"], last["requests"], "requests, RUB", last["rub"])
    elif last["event"] == "stopped":
        raise SystemExit("Stopped: " + last["reason"])
    else:
        print("Incomplete. Last event:", last["event"], last["utc"])


def main():
    os.umask(0o077)
    if sys.argv[1:2] == ["status"]:
        return status()
    if sys.argv[1:2] in (["plan"], ["task"]):
        return plan_args()
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False,
        epilog="These options run the synthetic example. For a project use pilot.sh task --help.")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--mock",action="store_true",help="Local responses, no provider calls")
    mode.add_argument("--live",action="store_true",help="Up to three paid AITunnel calls")
    mode.add_argument("--price",action="store_true",help="Public price check without a key")
    parser.add_argument("--report",type=Path,help="New JSONL file, required in live mode")
    args = parser.parse_args()
    if args.price:
        try:
            print(encode(quote()))
        except Exception as exc:
            parser.error(str(exc) if type(exc) is ValueError else type(exc).__name__)
        return
    if args.live and not args.report:
        parser.error("--live requires --report pointing to a new file")
    return execute(args)


def execute(args, packet=None, manifest=None):
    for cmd in ("dagu", "opencode", "curl"):
        if not shutil.which(cmd):
            raise SystemExit("Missing executable: " + cmd)
    os.umask(0o077)
    try:
        output = args.report.open("x", encoding="utf-8") if args.report else None
    except OSError as exc:
        raise SystemExit(f"Cannot create new report {args.report}: {exc.strerror}")
    def save(event,fields):
        line=encode({"event":event,"utc":datetime.now(timezone.utc).isoformat(),**fields})
        if output:
            print(line,file=output,flush=True)
        print(line,flush=True)
    try:
        save("start", {"mode":"live" if args.live else "mock", **(manifest or {})})
        with tempfile.TemporaryDirectory(prefix="gist-pilot-",dir="/private/tmp") as tmp:
            if packet:
                lab = Plan(Path(tmp), packet, bool(args.live), save, args.report.parent)
            else:
                lab = Lab(Path(tmp), IMAGE.read_bytes(), args.live, save)
            srv=server(lab)
            try:
                run(Path(tmp),lab,save)
            finally:
                srv.shutdown()
                srv.server_close()
    except KeyboardInterrupt:
        save("stopped", {"reason": "Interrupted"})
        return 130
    except Exception as exc:
        save("stopped",{"reason":str(exc) if type(exc) is ValueError else type(exc).__name__})
        return 1
    finally:
        if output:
            output.close()


if __name__=="__main__":
    sys.exit(main())
