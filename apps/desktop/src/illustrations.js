function mount(result) {
  if (typeof result === "string") return document.createTextNode(result);
  const node =
    result.name === "span"
      ? document.createElement("span")
      : document.createElementNS("http://www.w3.org/1998/Math/MathML", result.name);
  for (const [k, v] of Object.entries(result.attrs)) node.setAttribute(k, v);
  node.append(...result.children.map(mount));
  return node;
}

function draw({ flow, names, edges }) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const dx = flow ? 142 : 208;
  const x = (i) => dx * i + dx / 2;
  const height = flow ? 68 : 60 + edges.length * 52;
  svg.style.width = dx * names.length + "px";
  svg.style.height = height + "px";
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", edges.map((e) => [names[e.a], names[e.b], e.label].join(" ")).join(", "));
  function add(tag, attrs, label) {
    const n = document.createElementNS(svg.namespaceURI, tag);
    for (const [key, value] of Object.entries(attrs)) n.setAttribute(key, value);
    if (label) n.textContent = label;
    svg.append(n);
  }
  names.forEach((name, i) => {
    add("rect", { x: x(i) - 50, y: 14, rx: 7, width: 100, height: 36 });
    add("text", { x: x(i), y: 37 }, name);
    if (!flow) add("path", { d: `M${x(i)} 50 V${height}`, "stroke-dasharray": "3 4" });
  });
  edges.forEach(({ a, b, label, dashed }, i) => {
    const y = flow ? 32 : 90 + i * 52;
    const end = x(b) - (flow ? 50 : 0);
    const tip = end - Math.sign(b - a) * 7;
    add("path", { d: `M${x(a) + (flow ? 50 : 0)} ${y} H${end}`, "stroke-dasharray": dashed ? "4 3" : "none" });
    add("path", { d: `M${tip} ${y - 4} L${end} ${y} L${tip} ${y + 4}` });
    if (label) add("text", { x: (x(a) + x(b)) / 2, y: y - 9 }, label);
  });
  return svg;
}

export function render(jobs, preserve) {
  let stopped = false;
  const pool = [];

  for (const job of jobs) {
    const diagram = job.language === "mermaid";
    if (diagram) {
      job.target.closest(".listing").querySelector(".language").textContent = "Mermaid · Drawing…";
    }
    job.target.dataset.state = "pending";
    job.target.textContent = job.literal;
  }
  const queue = jobs.slice();
  const priority = new Map(
    queue.map((job) => {
      const rect = job.target.getBoundingClientRect();
      const visible = rect.bottom > 0 && rect.top < innerHeight;
      return [job, Number(!visible) * 2 + Number(job.language === "mermaid")];
    }),
  );
  queue.sort((a, b) => priority.get(b) - priority.get(a));
  function next(slot) {
    if (stopped || slot.job || !queue.length) return;
    const job = (slot.job = queue.pop());
    const { target, language, source, display } = job;
    const diagram = language === "mermaid";
    const limit = diagram ? 16 : language === "math" ? 8 : 64;
    function finish(result, dead = false) {
      clearTimeout(slot.timer);
      if (dead) {
        slot.worker?.terminate();
        slot.worker = null;
      }
      if (stopped) return;
      preserve(() => {
        if (diagram)
          target.closest(".listing").querySelector(".language").textContent = result
            ? "Mermaid"
            : "Mermaid · Source only";
        if (result) target.replaceChildren(diagram ? draw(result) : mount(result));
        else target.textContent = job.literal;
        target.dataset.state = result ? "ready" : "source";
      });
      slot.job = null;
      next(slot);
    }
    if (new TextEncoder().encode(source).length > limit * 1024) return queueMicrotask(() => finish(null));
    try {
      slot.worker ??= new Worker(new URL("./note-worker.js", import.meta.url), { type: "module" });
    } catch {
      return queueMicrotask(() => finish(null, true));
    }
    slot.worker.onmessage = (event) => finish(event.data);
    slot.worker.onerror = () => finish(null, true);
    slot.timer = setTimeout(() => finish(null, true), diagram ? 1000 : 200);
    slot.worker.postMessage({ language, source, display });
  }
  for (let i = 0; i < 2; i++) {
    pool.push({});
    next(pool[i]);
  }
  return () => {
    stopped = true;
    pool.forEach((slot) => {
      clearTimeout(slot.timer);
      slot.worker?.terminate();
    });
  };
}
