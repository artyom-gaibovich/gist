const assert = require("node:assert/strict");
const { join } = require("node:path");

function installIpc(seed) {
  const callbacks = new Map();
  const listeners = new Map();
  const commands = [];
  let nextCallback = 1;
  const records = seed?.records || Array.from({ length: 1248 }, (_, index) => {
    const n = index + 1;
    return { id: "R" + n, name: "Lecture " + n, course: "CS" + (index % 120 + 1), created: 100 };
  });
  const noteRows = seed?.notes || Array.from({ length: 480 }, (_, index) => ({
    id: index === 150 ? "R151" : "N" + (index + 1), record: index < 12 ? "R1" : "R151",
    title: "Summary · Lecture notes " + (index + 1), sourceLabel: index < 12 ? "Lecture 1" : "Lecture 151", course: index < 12 ? "CS1" : "CS31", prompt: "Summary", provider: "OpenAI", model: "test",
    preview: "A saved note", created: 100,
  }));
  const jobs = records.map((row, index) => ({
    id: row.id, name: row.name, record: row.id, course: row.course, tags: [], status: [3, 73, 147].includes(index) ? "queued" : "complete",
    stage: row.id === "R151" ? "generate" : "recognize", note: row.id === "R151" ? row.id : null,
    model: "small", attempt: 2, kind: "file", missing: false, standalone: false, created: 100,
    destination: row.id === "R151" ? "OpenAI · test" : null,
  }));
  const emit = event => {
    for (const [id, name] of listeners) {
      if (event === name) callbacks.get(id)?.({ event, id, payload: null });
    }
  };
  window.testLibrary = {
    commands, records, noteRows, emit,
    calls: [],
    slow: 0,
    error: false,
    removeAfter(n) { records.splice(n); emit("jobs-changed"); },
    arrival() {
      records.unshift({ id: "Rnew", name: "New recording", course: "NEW", created: 101 });
      jobs.unshift({ ...jobs[0], id: "Jnew", name: "New recording", status: "queued", record: "Rnew" });
      emit("jobs-changed");
    },
  };
  const mock = window.testLibrary;
  function readMockNote(row) {
    const snapshot = row.snapshot || { name: row.prompt, model: row.model, provider: row.provider, body: "Prompt", instruction: "" };
    let body = "## Key idea\n\n";
    const blocks = [{tag:"h2",start:0,end:11,children:[{tag:"text",start:3,end:11,value:"Key idea"}]}];
    const paragraphs = [row.preview, row.question].filter(Boolean);
    // Keep a long document for the page-two scroll restoration check.
    if (row.id === "N029") {
      for (let i=1;i<=35;i++) paragraphs.push("Example " + i + ". " + row.preview);
    }
    for (const value of paragraphs) {
      const start = body.length;
      const end = start + value.length;
      blocks.push({tag:"p",start,end,children:[{tag:"text",start,end,value}]});
      body += value + "\n\n";
    }
    return { ...row, body, snapshot, document: {blocks,readable:paragraphs.join("\n\n"),runs:[]} };
  }
  const slice = (rows, total, page, size) => {
    const pageCount = Math.ceil(rows.length / size);
    const actual = pageCount ? Math.min(page, pageCount) : null;
    const offset = actual ? (actual - 1) * size : 0;
    const visible = rows.slice(offset, offset + size);
    return { rows: visible, matchingTotal: rows.length, collectionTotal: total, size, page: actual, pageCount,
      range: actual ? { start: offset + 1, end: offset + visible.length } : null };
  };
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: (_, id) => listeners.delete(id) };
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "main" }, currentWebview: { label: "main" } },
    transformCallback(callback) { const id = nextCallback++; callbacks.set(id, callback); return id; },
    async invoke(command, args) {
      commands.push({ command, args });
      if (mock.delay?.command === command) {
        const { wait, fail } = mock.delay;
        delete mock.delay;
        if (wait) await new Promise(resolve => setTimeout(resolve, wait));
        if (fail) throw Error("Injected lookup failure");
      }
      switch (command) {
        case "plugin:event|listen": listeners.set(args.handler, args.event); return args.handler;
        case "plugin:event|unlisten": return;
        case "model_status": return "ready";
        case "profile": return seed?.profile || { configured: false, output_limit: 16384 };
        case "prompts": return seed?.prompts || [];
        case "workspace_summary": return { noteCourses: [...new Set([...records,...noteRows].map(row=>row.course).filter(Boolean))], courses: [...new Set(records.map(row => row.course))], activeJobs: jobs.filter(row => row.status === "queued").length };
        case "transcript_detail": {
          const row = records.find(row => row.id === args.id);
          return row ? { ...row, language: "en", tags: [], text: "The complete body of " + row.name + ".\n\n" + "A long transcript. ".repeat(550) } : null;
        }
        case "note_detail": {
          if (window.readerFixtures) return window.readerFixtures[args.id];
          const row = noteRows.find(row => row.id === args.id);
          if (row && seed) return readMockNote(row);
          return row ? { ...row, body: "A complete saved note", snapshot: { name: row.prompt, model: row.model, provider: row.provider, body: "Prompt", instruction: "" } } : null;
        }
        case "open_note_link":
          if (window.denyLaunch) throw Error("Injected launch failure");
          return;
        case "note_source": {
          const row = records.find(row => row.id === args.id);
          return row && { ...row, usable: !seed || !!row.speech };
        }
        case "note_sources_page": {
          const term = args.term.toLowerCase();
          return slice(records.filter(row => (!args.courses.length || args.courses.includes(row.course)) &&
            (row.name + " " + row.course).toLowerCase().includes(term.trim())), records.length, args.page, 25);
        }
        case "create_note": {
          const row = records.find(r=>r.id===args.id);
          if (!row?.speech || (args.courses.length && !args.courses.includes(row.course))) throw Error("Transcript unavailable.");
          const id = "J" + (mock.calls.length+1);
          mock.calls.push({ speech:row.speech, id:args.id, snapshot:args.note });
          noteRows.unshift({ id, record:row.id, sourceLabel:row.name, title:args.note.name+" · "+row.name,
            course:row.course, prompt:args.note.name, provider:args.note.provider, model:args.note.model,
            preview:row.point, snapshot:args.note, created:1800000000 });
          jobs.unshift({ ...jobs[0], id, name:row.name, status:"complete", stage:"generate", course:row.course, record:row.id, note:id, standalone:true });
          return;
        }
        case "collection_page": {
          const { scope, page, size, anchor } = args.request;
          let all;
          let matches;
          if (scope.kind === "transcripts") {
            all = records;
            matches = records.filter(row => !scope.courses.length || scope.courses.includes(row.course));
            if (scope.order === "oldest") matches.reverse();
          } else if (scope.kind === "jobs") {
            all = jobs;
            matches = jobs.filter(row => !scope.active || row.status === "queued");
          } else {
            all = scope.kind === "linkedNotes" ? noteRows.filter(row => row.record === scope.recordId) : noteRows;
            matches = scope.kind === "linkedNotes" ? all : all.filter(row=>!scope.courses.length || scope.courses.includes(row.course));
            if (scope.order === "oldest") matches.reverse();
          }
          const rank = anchor ? matches.findIndex(row => row.id === anchor.id) : -1;
          const slow = mock.slow === page;
          const error = mock.error;
          mock.error = false;
          const value = slice(slow ? matches.slice(0, -25) : matches, all.length, rank >= 0 ? Math.floor(rank / size) + 1 : page, size);
          if (slow) await new Promise(resolve => setTimeout(resolve, 600));
          if (error) throw Error("Injected read failure");
          return value;
        }
        default: throw Error("Unexpected command " + command);
      }
    },
  };
}

async function check(browser, width, height, full) {
  const errors = [];
  const page = await browser.newPage({ viewport: { width, height }, offline: true });
  page.setDefaultTimeout(5000);
  page.on("pageerror", error => errors.push(error.message));
  await page.route("http://gist.test/**", route => {
    const file = new URL(route.request().url()).pathname;
    return route.fulfill({ path: join(__dirname, "../dist", file === "/" ? "index.html" : file) });
  });
  await page.addInitScript(installIpc);
  await page.goto("http://gist.test");
  const range = async expected => {
    try {
      await page.waitForFunction(value => document.querySelector(".collection-range")?.textContent.split(". Page")[0] === value, expected);
    } catch (error) {
      throw new Error("Expected " + expected + ", got " + await page.locator(".collection-range").first().textContent().catch(() => "no pager"), { cause: error });
    }
  };
  const go = async (target, keyboard = false) => {
    const jump = page.getByRole("button", { name: "Go to page…", exact: true });
    if (keyboard) {
      await page.locator("main h1:visible").evaluate(heading => {
        heading.tabIndex = -1;
        heading.focus();
      });
      let reached = false;
      for (let attempt = 0; attempt < 110 && !reached; attempt++) {
        await page.keyboard.press("Tab");
        reached = await jump.evaluate(button => button === document.activeElement);
      }
      assert.ok(reached, "The numbered jump must be reachable by Tab");
      assert.equal(await jump.evaluate(button => getComputedStyle(button).outlineStyle), "solid");
      await page.keyboard.press("Enter");
    } else await jump.click();
    const field = page.getByRole("textbox", { name: /^Page number/ });
    await field.fill(String(target));
    await field.press("Enter");
  };
  const nav = label => page.locator("aside").getByRole("button", { name: label, exact: true }).click();
  const sizes = page.locator(".collection-pager select");
  const scroller = page.locator(".collection-rows");
  await range("1–25 of 1,248");
  assert.ok(await page.getByRole("button", { name: "Previous page", exact: true }).isDisabled());
  const geometry = await page.evaluate(() => {
    const box = selector => document.querySelector(selector).getBoundingClientRect();
    const intake = document.querySelector(".intake-scroll");
    const submit = box('button[form="transcript-form"]');
    return {
      footer: box(".collection-pager").bottom,
      first: Math.min(box(".collection-rows").bottom, box("tbody tr").bottom) - box("tbody tr").top,
      intake: intake.scrollHeight > intake.clientHeight,
      submitVisible: submit.top >= box("#intake").top && submit.bottom <= box("#intake").bottom &&
        submit.right <= box("#intake").right && submit.bottom < box(".collection-pane").top &&
        !intake.contains(document.querySelector('button[form="transcript-form"]')),
      fits: document.documentElement.scrollWidth <= innerWidth,
    };
  });
  assert.ok(geometry.footer <= height && geometry.first >= 26 && geometry.fits && geometry.submitVisible, JSON.stringify(geometry));
  if (height === 550) assert.ok(geometry.intake);
  await page.getByRole("button", { name: "Create transcript →", exact: true }).click();
  await page.getByText("Enter a course code and at least one tag.", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Files", exact: true }).click();
  await go(37, true);
  await range("901–925 of 1,248");
  if (process.env.GIST_SCREENSHOTS) await page.screenshot({
    path: join(process.env.GIST_SCREENSHOTS, "desktop-" + width + "x" + height + "-mocked.png"),
  });
  await go(50);
  await range("1,226–1,248 of 1,248");
  assert.ok(await page.getByRole("button", { name: "Next page", exact: true }).isDisabled());
  await go(51);
  await page.getByText("Enter a whole number from 1 to 50.").waitFor();
  await page.keyboard.press("Escape");
  await range("1,226–1,248 of 1,248");
  if (!full) {
    assert.deepEqual(errors, []);
    await page.close();
    return;
  }
  await go(7);
  await range("151–175 of 1,248");
  const row = page.getByRole("button", { name: "Lecture 155", exact: true });
  await row.scrollIntoViewIfNeeded();
  const offset = await scroller.evaluate(element => element.scrollTop);
  await row.click();
  await page.getByRole("heading", { name: "Lecture 155", exact: true }).waitFor();
  await page.evaluate(() => window.scrollTo(0, 340));
  const reading = await page.evaluate(() => window.scrollY);
  await page.evaluate(() => window.testLibrary.arrival());
  await page.waitForFunction(() => document.querySelector("aside .nav .badge")?.textContent === "4");
  assert.equal(await page.evaluate(() => window.scrollY), reading);
  await page.getByRole("button", { name: "← Transcripts", exact: true }).click();
  await range("151–175 of 1,249");
  assert.ok(await row.evaluate(element => element === document.activeElement));
  const returnedOffset = await scroller.evaluate(element => element.scrollTop);
  assert.ok(returnedOffset >= offset - 1);
  await nav("Notes");
  await range("1–10 of 480");
  await sizes.selectOption("25");
  await range("1–25 of 480");
  await nav("Transcripts");
  await range("151–175 of 1,249");
  assert.equal(await scroller.evaluate(element => element.scrollTop), returnedOffset);
  await scroller.evaluate(element => { element.scrollTop = 0; });
  await sizes.selectOption("50");
  await range("151–200 of 1,249");
  await page.locator("main").getByRole("button", { name: /^Course ·/ }).click();
  await page.getByRole("combobox", { name: "Course", exact: true }).fill("CS120");
  await page.getByRole("option", { name: "CS120", exact: true }).click();
  await page.keyboard.press("Escape");
  await range("1–10 of 10");
  await page.locator("main").getByRole("button", { name: /^Course ·/ }).click();
  await page.getByRole("option", { name: "All courses", exact: true }).click();
  await range("1–50 of 1,249");
  await sizes.selectOption("10");
  await range("1–10 of 1,249");
  await page.getByRole("button", { name: "Lecture 1", exact: true }).click();
  await range("1–5 of 12");
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await range("6–10 of 12");
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await range("11–12 of 12");
  await page.getByRole("button", { name: /Summary · Lecture notes 12/ }).click();
  await page.getByText("A complete saved note").waitFor();
  await page.getByRole("button", { name: "← Transcript", exact: true }).click();
  await range("11–12 of 12");
  await nav("Notes");
  await range("1–25 of 480");
  const countDetails = () => page.evaluate(() => window.testLibrary.commands.filter(c=>c.command==="note_detail").length);
  const old = await countDetails();
  await page.evaluate(() => {window.testLibrary.slow=2;});
  await go(2);
  await go(3);
  await range("51–75 of 480");
  await page.waitForTimeout(650);
  await range("51–75 of 480");
  assert.equal(await countDetails(),old);
  await page.evaluate(() => {window.testLibrary.slow=0;});
  await go(1);
  await range("1–25 of 480");
  await page.getByRole("button", { name: /New note/ }).click();
  await page.getByRole("textbox", { name: "Source transcript" }).fill("Lecture 151");
  await page.getByRole("button", { name: /Lecture 151 ·/ }).click();
  await page.locator(".chosen-source").getByText(/R151/).waitFor();
  await page.locator("aside").getByRole("button", { name: /Processing/ }).click();
  await range("1–25 of 1,249");
  await page.getByRole("button", { name: "Active jobs · 4" }).click();
  await range("1–4 of 4");
  await page.getByRole("button", { name: "All jobs" }).click();
  await range("1–25 of 1,249");
  await go(7);
  await range("151–175 of 1,249");
  const combined = page.locator('.job[data-row-id="R151"]');
  await combined.getByRole("button", { name: /Open transcript/ }).click();
  await page.getByRole("heading", { name: "Lecture 151" }).waitFor();
  await page.getByRole("button", { name: "← Processing", exact: true }).click();
  await range("151–175 of 1,249");
  await combined.getByRole("button", { name: /Open note/ }).click();
  await page.getByText("A complete saved note").waitFor();
  await nav("Transcripts");
  await range("1–10 of 1,249");
  await page.evaluate(() => { window.testLibrary.slow = 2; });
  await go(2);
  await go(3);
  await range("21–30 of 1,249");
  await page.waitForTimeout(650);
  await range("21–30 of 1,249");
  await page.evaluate(() => { window.testLibrary.error = true; });
  await go(2);
  await go(4);
  await range("31–40 of 1,249");
  await page.waitForTimeout(650);
  await range("31–40 of 1,249");
  assert.equal(await page.getByText("Could not load this page.").count(), 0);
  await page.evaluate(() => { window.testLibrary.slow = 0; window.testLibrary.error = true; });
  await go(5);
  await page.getByRole("alert").getByRole("button", { name: "Retry" }).click();
  await range("41–50 of 1,249");
  await sizes.selectOption("25");
  await range("26–50 of 1,249");
  await page.evaluate(() => window.testLibrary.removeAfter(51));
  await range("26–50 of 51");
  await go(3);
  await range("51–51 of 51");
  await page.evaluate(() => window.testLibrary.removeAfter(50));
  await range("26–50 of 50");
  await page.evaluate(() => window.testLibrary.removeAfter(0));
  await range("0 of 0");
  await page.getByText("No transcripts yet").waitFor();
  const commands = await page.evaluate(() => window.testLibrary.commands);
  assert.ok(commands.some(entry => entry.command === "note_source" && entry.args.id === "R151"));
  assert.ok(!commands.some(entry => ["jobs", "library", "notes", "transcript", "create_note", "check_connection"].includes(entry.command)));
  await page.reload();
  await range("1–25 of 1,248");
  await nav("Notes");
  await range("1–25 of 480");
  assert.deepEqual(errors, []);
  await page.close();
}

async function withBrowser(test) {
  const { chromium } = require(process.env.GIST_PLAYWRIGHT_PATH || "playwright");
  const browser = await chromium.launch({ executablePath: process.env.GIST_CHROME_PATH || undefined,
    args: process.env.GIST_SINGLE_PROCESS ? ["--single-process", "--in-process-gpu", "--disable-gpu"] : [] });
  try { await test(browser); } finally { await browser.close(); }
}

module.exports = {installIpc, withBrowser};
if (require.main === module) (async () => {
  for (const [width,height] of [[1200,800],[800,550]]) {
    await withBrowser(browser => check(browser,width,height,true));
    await withBrowser(browser => require("./notes-by-course.cjs")(browser,width,height,installIpc));
  }
  console.log("Desktop pagination and course notes passed at both sizes with mocked Tauri IPC.");
})().catch(error => { console.error(error); process.exitCode = 1; });
