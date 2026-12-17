"""One OpenCode session per assignment. No model-provided commands."""
import base64
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import ssl
import subprocess
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MODEL = "deepseek-v4.1-flash"
ROUTE = "wafer/us"
HOST = "api.aitunnel.ru"
OUTPUT = 2048
ROLES = ("investigate", "repair", "verify")
PNG = "60e2bd09f00da210f6be00a311953959549df3d3380696995914f2b2470cc0f3"
INPUT = {f"N{i}": "Лекция 12" if i < 5 else "video_001.mp4" for i in range(1, 6)}
TARGET = {k: "Лекция 12" for k in INPUT}
MOCK = {
    "investigate": {"id": "N5", "seen": "video_001.mp4", "expected": "Лекция 12"},
    "repair": {"id": "N5", "value": "Лекция 12"},
    "verify": {"verdict": "pass", "changed": ["N5"], "matches": 5},
}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def encode(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True)


def api(path, body=None, auth=None):
    """Fixed TLS host, no redirects, retries, proxy environment or credential logging."""
    tls = ssl.create_default_context()
    if not tls.get_ca_certs() and Path("/etc/ssl/cert.pem").is_file():
        tls.load_verify_locations("/etc/ssl/cert.pem")
    conn = http.client.HTTPSConnection(HOST, timeout=60, context=tls)
    headers = {"Accept": "application/json"}
    if body is not None:
        headers.update({"Content-Type": "application/json", "Authorization": auth})
    try:
        conn.request("GET" if body is None else "POST", path,
                     None if body is None else encode(body).encode(), headers)
        res = conn.getresponse()
        raw = res.read(2_000_000)
        require(res.status == 200, f"AITunnel HTTP {res.status}")
        return json.loads(raw)
    finally:
        conn.close()


def quote():
    catalog = api(f"/public/aitunnel/models/chat/{MODEL}/providers")
    require(catalog.get("preferences") and catalog.get("token_prices"), "No verifiable routing")
    choices = [p for p in catalog["providers"] if p["slug"] == ROUTE and not p.get("service_tier")]
    require(len(choices) == 1, "Route unavailable")
    p = choices[0]
    require(0 < p["prompt_cost"] <= 12 and 0 < p["completion_cost"] <= 120
            and 0 < p["context_size"] <= 1048576, "Rate or context outside approved range")
    for k, v in p.items():
        if k.endswith("_cost") and k not in ("prompt_cost", "completion_cost", "cache_read_cost"):
            require(not v, "Unexpected extra price component")
    require((p.get("cache_read_cost") or 0) <= 12 and not p.get("price_overrides"), "Tiered rate")
    return {k: p[k] for k in ("slug", "prompt_cost", "completion_cost", "context_size")}


def prompt(role, results, candidate):
    prefix = "Return only a JSON object, no markdown. "
    if role == "investigate":
        return prefix + ('Read the screenshot. All five notes link to the same renamed lecture. '
                         'Find the inconsistent source label. Copy exact characters. '
                         'Use keys id (row ID), seen (incorrect label), expected (correct label).')
    if role == "repair":
        return prefix + ('Propose the single correction to the source map. Use keys id and value. '
                         'Map: ' + encode(INPUT) + ' Diagnosis: ' + encode(results["investigate"]))
    return prefix + ('Check the candidate against this rule: all five original IDs must remain, '
                     'each label must be Лекция 12 and exactly one label must change. '
                     'Return verdict (pass or fail), changed (array of changed IDs), '
                     'matches (integer count of correct labels after repair). '
                     'Before: ' + encode(INPUT) + ' After: ' + encode(candidate))


class Lab:
    roles = ROLES
    agent = "label-check"
    description = "Source label experiment"
    title = "Synthetic "
    verdict = "pass"

    def question(self, role):
        return prompt(role, self.results, self.candidate)

    def simulate(self, role):
        return encode(MOCK[role])

    def __init__(self, root, image, live, save):
        if image is not None:
            require(hashlib.sha256(image).hexdigest() == PNG, "Unexpected screenshot")
        self.image = image
        self.root, self.live, self.save = root, live, save
        self.secret = secrets.token_hex(24)
        self.lock = threading.Lock()
        self.requests, self.results, self.candidate = {}, {}, {}
        self.error = None
        self.active = None

    def model(self, role, incoming, auth):
        with self.lock:
            require(self.active == role and role not in self.requests, "Duplicate or unexpected call")
            require(incoming["model"] == MODEL, "Wrong model")
            question = self.question(role)
            messages = encode(incoming["messages"])
            require(json.dumps(question, ensure_ascii=False)[1:-1] in messages, "Unexpected prompt")
            content = [{"type": "text", "text": question}]
            if role == "investigate":
                image = "data:image/png;base64," + base64.b64encode(self.image).decode()
                require(image in messages, "Screenshot bytes missing")
                content.append({"type": "image_url", "image_url": {"url": image}})
            ticket = {"role": role}
            if self.live:
                require(auth and auth.startswith("Bearer ") and len(auth) > 20,
                        "No active AITunnel credential in OpenCode")
                ticket["price"] = quote()
                # Upper bound even if the entire context were billed as input.
                require((len(self.requests) + 1) * (1048576 * 12 + OUTPUT * 120) <= 50_000_000,
                        "Budget exceeded")
            self.requests[role] = ticket
            self.save("request_reserved", ticket)
        if not self.live:
            return self.simulate(role)
        body = {"model": MODEL, "provider": {"only": [ROUTE], "allow_fallbacks": False},
                "messages": [{"role": "user", "content": content}], "max_tokens": OUTPUT,
                "stream": False}
        result = api("/v1/chat/completions", body, auth)
        usage = result.get("usage", {})
        ticket.update(model=result.get("model"), input=usage.get("prompt_tokens"),
                      output=usage.get("completion_tokens"), cost_rub=usage.get("cost_rub"))
        self.save("provider_usage", ticket)
        require(ticket["cost_rub"] is not None and 0 <= float(ticket["cost_rub"]) <= 12.83,
                "Missing or unexpected charge")
        require(MODEL in str(ticket["model"]), "Provider returned another model")
        msg = result["choices"][0]["message"]["content"]
        require(isinstance(msg, str) and 0 < len(msg) < 24000, "Missing or oversized response")
        return msg

    def step(self, role):
        with self.lock:
            require(self.active is None and not self.error and len(self.results) < len(self.roles)
                    and role == self.roles[len(self.results)], "Wrong step order")
            self.active = role
        self.save("role_started", {"role": role})
        start = time.monotonic()
        folder = self.root / role
        folder.mkdir()
        provider = "aitunnel" if self.live else "fixture"
        model = provider + "/" + MODEL
        endpoint = self.url + "/" + role + "/v1"
        settings = {"baseURL": endpoint}
        if not self.live:
            settings["apiKey"] = "mock-only"
        config = {"providers": {provider: {
            "package": "@opencode/ai/providers/openai-compatible",
            "settings": settings, "env": ["AITUNNEL_API_KEY" if self.live else "FIXTURE_KEY"],
            "models": {MODEL: {"name": "DeepSeek V4.1 Flash",
                "limit": {"context": 1048576, "output": OUTPUT},
                "capabilities": {"tools": True, "input": ["text", "image"], "output": ["text"]}}}}},
            "agents": {"lab": {"mode": "primary", "steps": 1,
                         "permissions": [{"action": "*", "resource": "*", "effect": "deny"}]}},
            "model": model}
        (folder / "opencode.json").write_text(encode(config))
        env = {k: os.environ[k] for k in ("PATH","HOME","TMPDIR","XDG_DATA_HOME","OPENCODE_DB")
               if k in os.environ}
        if not self.live:
            env.update(HOME=str(folder), FIXTURE_KEY="mock-only",
                       XDG_DATA_HOME=str(folder / "data"))
            env.pop("OPENCODE_DB", None)
        elif os.getenv("AITUNNEL_API_KEY"):
            env["AITUNNEL_API_KEY"] = os.environ["AITUNNEL_API_KEY"]
        env.update(XDG_CONFIG_HOME=str(folder / "config"), XDG_CACHE_HOME=str(folder / "cache"),
                   XDG_STATE_HOME=str(folder / "state"), OPENCODE_DISABLE_AUTOUPDATE="1",
                   OPENCODE_DISABLE_MODELS_FETCH="1")
        cmd = ["opencode", "run", "--standalone", "--title", self.title + role,
               "--format", "json", "--agent", "lab", "--model", model]
        if role == "investigate":
            (folder / "example.png").write_bytes(self.image)
            cmd.extend(["--file", "example.png"])
        proc = subprocess.run(cmd, input=self.question(role).encode(), cwd=folder, env=env, capture_output=True, timeout=100)
        require(not self.error, self.error or "Transport failed")
        require(proc.returncode == 0, "OpenCode failed before completing the role")
        events = [json.loads(line) for line in proc.stdout.splitlines() if line.startswith(b"{")]
        session = next((e.get("sessionID") or e.get("sessionId") for e in events
                        if e.get("sessionID") or e.get("sessionId")), None)
        text = "".join(e["part"]["text"] for e in events if e.get("type") == "text")
        require(role in self.requests and session and text,
                "Missing session, relay request or text, event fields " + str([list(e) for e in events[:2]]))
        require(all(r.get("session") != session for r in self.requests.values()), "Session reused")
        self.requests[role]["session"] = session
        self.accept(role, session, text, round(time.monotonic()-start, 2))
        self.active = None
        digest = hashlib.sha256(encode(self.candidate).encode()).hexdigest()
        if role == self.roles[-1]:
            return f"verdict={self.verdict}\ndigest={digest}\n".encode()
        return b"ok"

    def accept(self, role, session, text, seconds):
        parsed = json.loads(re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip()))
        require(parsed == MOCK[role], "Independent check rejected " + role)
        self.results[role] = parsed
        if role == "repair":
            self.candidate = {**INPUT, parsed["id"]: parsed["value"]}
            require(self.candidate == TARGET, "Unexpected candidate")
        self.save("verified_step", {"role": role, "session": session, "result": parsed,
                                   "seconds": seconds})


class Plan(Lab):
    roles = ("research", "specification", "review")
    agent = "task-plan"
    description = "Read-only task planning"
    title = "Task plan "
    verdict = "reports-delivered"

    def __init__(self, root, packet, live, save, output):
        self.packet, self.output = packet, output
        self.title += output.name + " "
        super().__init__(root, None, live, save)

    def question(self, role):
        instructions = self.packet["instructions"]
        prior = ""
        index = self.roles.index(role)
        if index:
            previous = self.roles[index-1]
            prior = f"\nPrevious {previous} report\n" + self.results[previous]
        return (instructions["common"] + "\n" + instructions[role] + "\n"
                + encode(self.packet["files"]) + prior)

    def simulate(self, role):
        return f"MOCK · {role} · transport check only. No analysis.\nEND OF REPORT"

    def accept(self, role, session, text, seconds):
        text = text.strip()
        require(text.endswith("\nEND OF REPORT") and len(text) > 30, "Incomplete report for " + role)
        if not self.live:
            require(text == self.simulate(role), "Unexpected mock")
        name = f"{self.roles.index(role)+1:02}-{role}.md"
        (self.output / name).write_text(text)
        self.results[role] = text
        self.candidate[name] = hashlib.sha256(text.encode()).hexdigest()
        self.save("report_saved", {"role": role, "session": session, "path": name,
                                   "sha256": self.candidate[name], "seconds": seconds})


def server(lab):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_POST(self):
            path = self.path.split("/")
            if len(path) < 3 or path[1] != lab.secret or path[2] not in lab.roles:
                self.send_error(404)
                return
            role = path[2]
            try:
                if len(path) == 3:
                    body = lab.step(role)
                    mime = "text/plain"
                else:
                    require(path[3:] == ["v1", "chat", "completions"], "Unexpected provider route")
                    size = int(self.headers["Content-Length"])
                    require(0 < size <= 800000, "Unexpected input size")
                    incoming = json.loads(self.rfile.read(size))
                    reply = lab.model(role, incoming, self.headers.get("Authorization"))
                    def chunk(delta, reason):
                        return "data: " + encode({"id": "chatcmpl-pilot", "created": int(time.time()),
                            "model": MODEL, "object": "chat.completion.chunk", "choices": [
                                {"index": 0, "delta": delta, "finish_reason": reason}]}) + "\n\n"
                    body = (chunk({"role":"assistant", "content":reply}, None)
                            + chunk({}, "stop") + "data: [DONE]\n\n").encode()
                    mime = "text/event-stream"
            except Exception as exc:
                # Do not log request headers, raw provider errors or model messages.
                lab.error = lab.error or (str(exc) if type(exc) is ValueError else type(exc).__name__)
                self.send_error(400)
                return
            self.send_response(200)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    lab.url = f"http://127.0.0.1:{httpd.server_port}/{lab.secret}"
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd
