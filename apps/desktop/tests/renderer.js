import assert from "node:assert/strict";
import { render } from "../src/illustrations";
let result;
globalThis.postMessage = (value) => {
  result = value;
};
await import("../src/note-worker");
function accepts(language, source) {
  result = undefined;
  self.onmessage({ data: { language, source, display: false } });
  assert.notEqual(result, undefined);
  return !!result;
}
for (const delta of [-1, 0, 1]) {
  const flow = Array.from({ length: 99 + delta }, (_, i) => "N" + i + " --> N" + (i + 1));
  assert.equal(accepts("mermaid", "flowchart LR\n" + flow.join("\n")), delta <= 0);
  assert.equal(accepts("mermaid", "sequenceDiagram\n" + "A->>B: Ping\n".repeat(200 + delta)), delta <= 0);
  assert.equal(accepts("math", "\\def\\X{x}" + "\\X ".repeat(500 + delta)), delta <= 0);
}
assert(!accepts("math", "\\href{https://example.org}{link}"));
assert(!accepts("mermaid", "flowchart LR\nA --> B\nclick A action"));
const lecture = `flowchart TD
    ML["Машинное обучение"] --> SL["Supervised Learning<br/>Обучение с учителем"]
    ML --> UL["Unsupervised Learning<br/>Обучение без учителя"]
    ML --> RL["Reinforcement Learning<br/>Обучение с подкреплением"]
    SL --> SL1["Классификация"]
    SL --> SL2["Регрессия"]
    SL --> SL3["Ранжирование"]
    UL --> UL1["Кластеризация"]
    UL --> UL2["Понижение размерности"]
    RL --> RL1["Агент + среда + награда"]`;
assert(accepts("mermaid", lecture));
assert.equal(result.vertical, true);
assert.equal(result.edges.length, 9);
assert.deepEqual(result.nodes.map((node) => node.rank), [0, 1, 1, 1, 2, 2, 2, 2, 2, 2]);
assert.deepEqual(result.nodes[1].rows, ["Supervised Learning", "Обучение с учителем"]);
assert.deepEqual(result.nodes[9].rows, ["Агент + среда + награда"]);
assert(accepts("mermaid", 'flowchart LR\nB --> C\nA["Start"] --> B["Next"]'));
assert.equal(result.vertical, false);
assert.deepEqual(result.nodes.map((node) => node.rank), [1, 2, 0]);
assert.deepEqual(result.nodes[0].rows, ["Next"]);
assert(!accepts("mermaid", "flowchart TD\nA --> B\nB --> A"));
assert(!accepts("mermaid", 'flowchart TD\nA["<img src=x>"] --> B'));
assert(!accepts("mermaid", 'flowchart TD\nA["<br onclick=alert(1)>"] --> B'));

globalThis.innerHeight = 500;
let active = 0,
  sent = 0,
  fault;
globalThis.Worker = class {
  constructor() {
    assert(++active <= 2);
  }
  terminate() {
    active--;
  }
  postMessage() {
    sent++;
    if (fault === "stall") return;
    queueMicrotask(() => (fault === "error" ? this.onerror() : this.onmessage({ data: null })));
  }
};
function job(language, size) {
  const target = {
    dataset: {},
    getBoundingClientRect: () => ({ top: 1, bottom: 3 }),
    closest: () => ({ querySelector: () => ({}) }),
  };
  return { target, language, source: "é" + "x".repeat(size - 2), literal: "source" };
}
const run = (jobs) => render(jobs, (update) => update());
for (const [language, kib] of [
  ["math", 8],
  ["mermaid", 16],
  ["python", 64],
]) {
  const jobs = [-1, 0, 1].map((delta) => job(language, kib * 1024 + delta));
  sent = 0;
  const cancel = run(jobs);
  await Bun.sleep(5);
  assert.equal(sent, 2);
  assert(jobs.every((j) => j.target.dataset.state === "source" && j.target.textContent === "source"));
  cancel();
  assert.equal(active, 0);
}
for (fault of ["error", "stall"]) {
  const jobs = [job("math", 7), job("mermaid", 15), job("python", 40)];
  const cancel = run(jobs);
  if (fault === "stall") {
    await Bun.sleep(150);
    assert.equal(jobs[0].target.dataset.state, "pending");
    await Bun.sleep(110);
    assert.equal(jobs[0].target.dataset.state, "source");
  }
  await Bun.sleep(fault === "error" ? 10 : 1050);
  assert(jobs.every((j) => j.target.dataset.state === "source"));
  cancel();
  assert.equal(active, 0);
}
run([job("math", 5), job("python", 5)])();
assert.equal(active, 0);
console.log("Worker limits, failure, cancellation and timeout recovery passed");
self.onmessage = null;
