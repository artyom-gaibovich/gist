// Loaded by the isolated loopback review server, never by the production build.
const clock = () => performance.now();
const frame = () => new Promise(resolve => {
  const timer = setTimeout(resolve, 50);
  requestAnimationFrame(() => { clearTimeout(timer); resolve(); });
});
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const find = (selector, root = document) => root.querySelector(selector);
const heading = () => [...document.querySelectorAll("main h1")].find(node => node.getClientRects().length);
const invoke = (name, args) => window.__TAURI_INTERNALS__.invoke(name, args);
const range = () => find(".collection-range")?.textContent.split(". Page")[0];
const actualPage = () => Number(find(".collection-range .sr-only")?.textContent.match(/Page (\d+)/)?.[1]);
const pages = count => Math.ceil(count / 10);
const testOutput = { viewport: [innerWidth, innerHeight], platform: navigator.userAgent };

async function until(check, description) {
  const end = clock() + 12000;
  for (;;) {
    const result = check();
    if (result) return result;
    if (clock() >= end) break;
    await frame();
  }
  throw new Error("Timed out waiting for " + description + ", observed " + range() +
    ", rows=" + document.querySelectorAll(".collection-rows [data-row-id]").length +
    ", busy=" + find(".collection-rows")?.getAttribute("aria-busy") +
    ", heading=" + heading()?.textContent);
}

function click(selector, root = document) {
  const control = find(selector, root);
  assert(control && !control.disabled, "Unavailable control: " + selector);
  control.click();
}

function section(name) {
  const button = [...document.querySelectorAll("aside .nav")].find(node => node.textContent.trim().startsWith(name));
  assert(button, "Missing section " + name);
  button.click();
}

function chooseSize(size) {
  const select = find(".collection-pager select");
  select.value = String(size);
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

function setInput(input, text) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, String(text));
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

async function go(target) {
  click(".collection-pager nav > button:last-child");
  const dialog = find(".page-dialog[open]");
  assert(dialog, "The numbered footer must open its page dialog.");
  const input = find("input", dialog);
  await until(() => document.activeElement === input, "dialog focus");
  setInput(input, target);
  const started = clock();
  find("form", dialog).requestSubmit();
  await until(() => actualPage() === target && !!find(".collection-rows[aria-busy=false] [data-row-id]"), "page " + target);
  await frame();
  return clock() - started;
}

async function walk() {
  await until(() => range() === "1–25 of 1,248", "the first transcript page");
  const geometry = () => {
    const box = selector => find(selector).getBoundingClientRect();
    return {
      footerBottom: box(".collection-pager").bottom,
      visibleFirstRow: Math.min(box(".collection-rows").bottom, box("tbody tr").bottom) - box("tbody tr").top,
      intakeScroll: find(".intake-scroll").scrollHeight > find(".intake-scroll").clientHeight,
      pageWidth: document.documentElement.scrollWidth,
    };
  };
  testOutput.geometry = geometry();
  assert(testOutput.geometry.footerBottom <= innerHeight && testOutput.geometry.visibleFirstRow >= 26, "The expanded intake hides the footer or first row.");
  if (innerHeight <= 550) assert(testOutput.geometry.intakeScroll, "The intake must scroll independently.");
  await go(50);
  assert(range() === "1,226–1,248 of 1,248", "Last page boundaries");
  await go(7);
  const rows = find(".collection-rows");
  const opening = find('[data-row-id="R0154"] button');
  opening.scrollIntoView({ block: "nearest" });
  opening.focus({ preventScroll: true });
  const scroll = rows.scrollTop;
  opening.click();
  await until(() => !!find(".linked-notes"), "the transcript detail");
  const title = heading().textContent;
  window.scrollTo(0, 100);
  await frame();
  const reading = scrollY;
  await fetch("/arrival", { method: "POST" });
  await invoke("plugin:event|emit", { event: "jobs-changed", payload: null });
  await until(() => find("aside .nav .badge")?.textContent === "1", "active job after event");
  assert(heading().textContent === title && scrollY === reading, "An arrival reset the reader.");
  click("main > .back");
  await until(() => actualPage() === 7 && find(".collection-rows")?.getAttribute("aria-busy") === "false", "return to page 7");
  assert(document.activeElement.dataset.rowAction === "transcript:R0154", "Return focus changed");
  assert(Math.abs(find(".collection-rows").scrollTop - scroll) <= 1,
    "Return scroll changed from " + scroll + " to " + find(".collection-rows").scrollTop);
  section("Notes");
  await until(() => range() === "1–10 of 480", "notes section");
  chooseSize(25);
  await until(() => range() === "1–25 of 480", "notes at 25");
  section("Transcripts");
  await until(() => range() === "151–175 of 1,248", "page 7 after switching sections");
  await go(1);
  click('[data-row-id="R0001"] button');
  await until(() => range() === "1–5 of 12", "linked notes");
  await go(3);
  assert(range() === "11–12 of 12", "Linked notes last range");
  click(".linked-notes .note-row:last-child");
  await until(() => heading()?.textContent.startsWith("Summary · "), "linked note reader");
  click("main > .back");
  await until(() => range() === "11–12 of 12", "linked notes return");
  section("Processing");
  await until(() => range() === "1–25 of 1,728", "job history");
  await go(22);
  assert(find('.job[data-row-id="R0047"]')?.textContent.includes("Source file unavailable"), "Off-page recovery is missing.");
  await go(33);
  const combined = find('.job[data-row-id="R0325"]');
  click('[data-row-action$=":transcript"]', combined);
  await until(() => !!find(".linked-notes"), "off-page transcript");
  click("main > .back");
  await until(() => actualPage() === 33 && find('.job[data-row-id="R0325"]'), "return to job");
  click('[data-row-action$=":note"]', find('.job[data-row-id="R0325"]'));
  await until(() => heading()?.textContent.startsWith("Summary · "), "off-page note");
  section("Transcripts");
  await until(() => range() === "1–25 of 1,248", "transcript section");
  chooseSize(10);
  await until(() => range() === "1–10 of 1,248", "transcripts at 10");
  await go(37);
  assert(range() === "361–370 of 1,248", "Page 37 at ten rows");
  chooseSize(25);
  await until(() => find(".collection-pager select")?.value === "25" && find(".collection-rows")?.getAttribute("aria-busy") === "false", "size for screenshot");
  await go(37);
  localStorage.setItem("collection-page-size-v1:transcripts", "10");
  assert(range() === "901–925 of 1,248", "Page 37 at the default size");
  testOutput.walkthrough = "passed";
}

async function restart() {
  await until(() => range() === "1–10 of 1,248", "offline fixture restart");
  section("Notes");
  await until(() => range() === "1–25 of 480", "saved notes size after restart");
  testOutput.restart = "passed";
}

async function benchmark() {
  const summary = await invoke("workspace_summary");
  testOutput.global = { courses: summary.courses.length, activeJobs: summary.activeJobs };
  testOutput.series = [];
  for (const [label, scope, count] of [
    ["Transcripts", { kind: "transcripts" }, window.fixture.transcripts],
    ["Notes", { kind: "notes" }, window.fixture.notes],
  ]) {
    section(label);
    await until(() => !!find(".collection-rows[aria-busy=false] [data-row-id]"), label + " first page");
    chooseSize(10);
    await until(() => find(".collection-rows")?.getAttribute("aria-busy") === "false" &&
      find(".collection-rows [data-row-id]") && document.querySelectorAll(".collection-rows [data-row-id]").length === 10, label + " ten rows");
    for (const [position, target] of [["first", 1], ["middle", Math.ceil(pages(count) / 2)], ["last", pages(count)]]) {
      const alternate = target === 1 ? 2 : 1;
      const timings = [];
      for (let trial = 0; trial < 18; trial++) {
        await go(alternate);
        const duration = await go(target);
        if (trial >= 3) timings.push(duration);
      }
      const response = await invoke("collection_page", { request: { scope, page: target, size: 10 } });
      assert(document.querySelectorAll(".collection-rows [data-row-id]").length <= 10, "Rendered rows exceeded size");
      assert(response.rows.every(row => !("text" in row || "body" in row || "snapshot" in row)), "Full document in IPC");
      const sorted = [...timings].sort((a, b) => a - b);
      testOutput.series.push({ label, position, page: target, warmup: 3, samples: timings,
        p95_ms: sorted[Math.ceil(sorted.length * .95) - 1], payload_bytes: new TextEncoder().encode(JSON.stringify(response)).length,
        rows: response.rows.length });
    }
  }
}

(async () => {
  try {
    await until(() => !!find(".collection-rows[aria-busy=false] [data-row-id]"), "first usable native rows");
    testOutput.cold_first_rows_ms = clock();
    if (window.fixture.restart) await restart();
    else if (window.fixture.size === "walkthrough") await walk();
    else await benchmark();
  } catch (error) {
    testOutput.error = error.message + "\n" + error.stack;
  }
  await fetch("/report", { method: "POST", body: JSON.stringify(testOutput) });
})();
