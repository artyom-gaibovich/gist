"""Run native pagination checks with disposable data and a loopback-only test server."""

import argparse
import importlib.util
import json
import os
import queue
import signal
import sqlite3
import subprocess
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
DESKTOP = HERE.parent
spec = importlib.util.spec_from_file_location("pagination_fixture", HERE / "pagination-fixture.py")
fixture = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)


def app_rss(process):
    processes = subprocess.check_output(["ps", "-ax", "-o", "pid=,ppid=,rss=,comm="], text=True)
    children = {}
    for line in processes.splitlines():
        pid, parent, rss, executable = line.strip().split(maxsplit=3)
        children[int(pid)] = (int(parent), int(rss), executable)
    family = {process.pid}
    while (new := family | {pid for pid, row in children.items() if row[0] in family}) != family:
        family = new
    return max((row[1] for pid, row in children.items() if pid in family and row[2].endswith("/gist")), default=0)


def run(size, width, height, output, offline):
    profile = f"com.reeltext.pagination-review-{os.getpid()}-{size}-{width}"
    data = Path.home() / "Library/Application Support" / profile
    data.mkdir(parents=True, exist_ok=False)
    database = data / "library.sqlite"
    evidence = fixture.create_fixture(database, size)
    results = queue.Queue()
    name = f"{size}-{width}x{height}"
    restarting = False
    visits = []

    class Server(SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=DESKTOP / "dist", **kwargs)

        def log_message(self, _format, *_args):
            pass

        def send(self, body, mime):
            self.send_response(200)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if self.path == "/":
                visits.append({"restart": restarting, "referer": self.headers.get("Referer")})
                index = (DESKTOP / "dist/index.html").read_bytes()
                self.send(index.replace(b"</body>", b'<script src="/native-review.js" defer></script></body>'), "text/html")
            elif self.path == "/native-review.js":
                config = "window.fixture = " + json.dumps({**evidence, "restart": restarting}) + ";\n"
                self.send(config.encode() + (HERE / "native-review.js").read_bytes(), "text/javascript")
            else:
                super().do_GET()

        def do_POST(self):
            if self.path == "/report":
                results.put(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))
            elif self.path == "/arrival" and size == "walkthrough":
                with sqlite3.connect(database) as db:
                    db.execute(
                        "INSERT INTO jobs(id,name,course,tags,stage,status) "
                        "VALUES('review-arrival','New fixture job','REVIEW','[]','recognize','running')",
                    )
                self.rfile.read(int(self.headers.get("Content-Length", "0")))
            else:
                self.send_error(404)
                return
            self.send(b"{}", "application/json")

    browser = ThreadingHTTPServer(("127.0.0.1", 0), Server)
    worker = threading.Thread(target=browser.serve_forever, daemon=True)
    worker.start()
    config = {
        "identifier": profile,
        "productName": "Gist Pagination Review",
        "build": {"devUrl": f"http://127.0.0.1:{browser.server_port}", "beforeDevCommand": None},
        "app": {
            "windows": [{"title": "Gist Pagination Review", "width": width, "height": height, "minWidth": 800, "minHeight": 550}],
            "security": {"capabilities": ["default", {"identifier": "review-event", "windows": ["main"],
                                                      "permissions": ["core:event:allow-emit"]}]},
        },
    }
    env = os.environ.copy()
    env["PATH"] = str(Path.home() / ".bun/bin") + ":" + str(Path.home() / ".cargo/bin") + ":" + env["PATH"]
    with (output / (name + ".log")).open("w") as log:
        command = ["bun", "run", "tauri", "dev", "--no-watch", "--config", json.dumps(config)]
        if offline:
            env["CARGO_NET_OFFLINE"] = "true"
            command = [
                "/usr/bin/sandbox-exec", "-p",
                '(version 1) (allow default) (deny network-outbound) (allow network-outbound (remote ip "localhost:*"))',
                *command,
            ]
        def start():
            return subprocess.Popen(command, cwd=DESKTOP, env=env, stdout=log, stderr=log, start_new_session=True)

        def wait_report(process):
            try:
                return results.get(timeout=140)
            except queue.Empty:
                if process.poll() is not None:
                    raise RuntimeError(f"Tauri exited with code {process.returncode}; see {log.name}")
                raise TimeoutError(f"Native review did not report; see {log.name}") from None

        def stop(process):
            if process.poll() is None:
                os.killpg(process.pid, signal.SIGTERM)
                process.wait(timeout=10)

        process = start()
        collecting = threading.Event()
        peak = [0]

        def sample_memory():
            while not collecting.wait(.25):
                peak[0] = max(peak[0], app_rss(process))

        samples = threading.Thread(target=sample_memory, daemon=True)
        samples.start()
        try:
            outcome = wait_report(process)
            outcome["peak_app_rss_kib"] = max(peak[0], app_rss(process))
            if size == "walkthrough" and "error" not in outcome:
                stop(process)
                restarting = True
                process = start()
                restart_outcome = wait_report(process)
                outcome["restart"] = restart_outcome
                if "error" in restart_outcome:
                    outcome["error"] = restart_outcome["error"]
            outcome.update(evidence)
            outcome["outbound_network_restricted"] = offline
            outcome["index_requests"] = visits
            (output / (name + ".json")).write_text(json.dumps(outcome, indent=2) + "\n")
            print(name, json.dumps({key: value for key, value in outcome.items() if key != "series"}), flush=True)
            if "error" in outcome:
                raise RuntimeError(outcome["error"])
        finally:
            collecting.set()
            samples.join()
            stop(process)
            browser.shutdown()
            browser.server_close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--case", choices=["all", "walkthrough", "small", "medium", "large"], default="all")
    parser.add_argument("--offline", action="store_true", help="Allow the native review app to reach loopback only")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    failures = []

    def run_case(size, width, height):
        try:
            run(size, width, height, args.output, args.offline)
        except (RuntimeError, TimeoutError) as error:
            failures.append(f"{size} {width}x{height}: {error}")

    if args.case in ("all", "walkthrough"):
        run_case("walkthrough", 800, 550)
        run_case("walkthrough", 1200, 800)
    if args.case not in ("walkthrough",):
        for size in ["small", "medium", "large"] if args.case == "all" else [args.case]:
            run_case(size, 1200, 800)
    if failures:
        raise SystemExit("\n".join(failures))
