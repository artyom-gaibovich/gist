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

function wrapRows(rows, context, limit) {
  const wrapped = [];
  for (const row of rows) {
    let line = "";
    for (const word of row.split(/\s+/)) {
      if (line && context.measureText(line + " " + word).width > limit) {
        wrapped.push(line);
        line = "";
      }
      line = line ? line + " " + word : word;
    }
    wrapped.push(line);
  }
  return wrapped;
}

function drawFlowchart(svg, add, { nodes, edges, vertical }, available) {
  const context = document.createElement("canvas").getContext("2d");
  context.font = "14px -apple-system, sans-serif";
  const gap = 12;
  const inset = 8;
  const padding = 16;
  const levels = [];
  const counts = [];
  for (const { rank } of nodes) counts[rank] = (counts[rank] ?? 0) + 1;
  const boxes = nodes.map(({ rank, rows }) => {
    const limit = Math.max(100, (available - 2 * inset + gap) / counts[rank] - gap - padding);
    const lines = vertical ? wrapRows(rows, context, limit) : rows;
    const width = Math.max(100, ...lines.map((row) => Math.ceil(context.measureText(row).width) + padding));
    const height = 16 + lines.length * 20;
    const box = {
      rank,
      rows: lines,
      width,
      height,
      depth: vertical ? height : width,
      span: vertical ? width : height,
    };
    (levels[rank] ??= []).push(box);
    return box;
  });

  // Use the same layout for both directions, swapping the axes for LR.
  const spans = levels.map((level) => level.reduce((sum, box) => sum + box.span + gap, -gap));
  const breadth = Math.max(...spans);
  const levelGap = 42;
  let depth = inset;
  levels.forEach((level, index) => {
    const size = Math.max(...level.map((box) => box.depth));
    let offset = inset + (breadth - spans[index]) / 2;
    for (const box of level) {
      box.center = offset + box.span / 2;
      box.start = depth + (size - box.depth) / 2;
      box.end = box.start + box.depth;
      offset += box.span + gap;
    }
    depth += size + levelGap;
  });

  const point = (d, c) => vertical ? c + " " + d : d + " " + c;
  const name = (index) => nodes[index].rows.join(" ");
  svg.setAttribute("aria-label", edges.map(({ a, b }) => name(a) + " → " + name(b)).join(", "));
  let outside = breadth + inset;
  for (const { a, b } of edges) {
    const from = boxes[a];
    const to = boxes[b];
    const start = point(from.end, from.center);
    const end = point(to.start, to.center);
    let bends = [point(from.end + 6, from.center), point(to.start - 9, to.center)];
    if (to.rank > from.rank + 1) {
      // Route long edges around intermediate nodes.
      outside += 12;
      const exit = Math.max(...levels[from.rank].map((box) => box.end)) + 14;
      const entry = Math.min(...levels[to.rank].map((box) => box.start)) - 14;
      bends = [point(exit, from.center), point(exit, outside), point(entry, outside), point(entry, to.center)];
    }
    add("path", { d: "M" + [start, ...bends, end].join(" L") });
    const wing = (delta) => point(to.start - 7, to.center + delta);
    add("path", { d: "M" + wing(-4) + " L" + end + " L" + wing(4) });
  }

  for (const box of boxes) {
    const mid = (box.start + box.end) / 2;
    const x = vertical ? box.center : mid;
    const y = vertical ? mid : box.center;
    const { width, height, rows } = box;
    add("rect", { x: x - width / 2, y: y - height / 2, rx: 7, width, height });
    rows.forEach((row, i) => add("text", { x, y: y - height / 2 + 23 + i * 20 }, row));
  }
  depth += inset - levelGap;
  svg.style.width = (vertical ? outside + inset : depth) + "px";
  svg.style.height = (vertical ? depth : outside + inset) + "px";
}

function draw(result, container) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("role", "img");
  function add(tag, attrs, label) {
    const n = document.createElementNS(svg.namespaceURI, tag);
    for (const [key, value] of Object.entries(attrs)) n.setAttribute(key, value);
    if (label) n.textContent = label;
    svg.append(n);
  }
  if (result.nodes) {
    const style = getComputedStyle(container);
    const available = container.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    drawFlowchart(svg, add, result, available);
    return svg;
  }

  const { names, edges } = result;
  const dx = 208;
  const x = (i) => dx * i + dx / 2;
  const height = 60 + edges.length * 52;
  svg.style.width = dx * names.length + "px";
  svg.style.height = height + "px";
  svg.setAttribute("aria-label", edges.map((e) => [names[e.a], names[e.b], e.label].join(" ")).join(", "));
  names.forEach((name, i) => {
    add("rect", { x: x(i) - 50, y: 14, rx: 7, width: 100, height: 36 });
    add("text", { x: x(i), y: 37 }, name);
    add("path", { d: `M${x(i)} 50 V${height}`, "stroke-dasharray": "3 4" });
  });
  edges.forEach(({ a, b, label, dashed }, i) => {
    const y = 90 + i * 52;
    const end = x(b);
    const tip = end - Math.sign(b - a) * 7;
    add("path", { d: `M${x(a)} ${y} H${end}`, "stroke-dasharray": dashed ? "4 3" : "none" });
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
        if (result) target.replaceChildren(diagram ? draw(result, target.parentElement) : mount(result));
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
