const { readFileSync, mkdtempSync, writeFileSync } = require("node:fs");
const { join, resolve } = require("node:path");
const { tmpdir } = require("node:os");
const { execFileSync } = require("node:child_process");
const assert = require("node:assert/strict");
const { chromium } = require(process.env.GIST_PLAYWRIGHT_PATH || "playwright");
const { installIpc } = require("./library-pagination.cjs");
const base = resolve(__dirname, "..");
const temp = mkdtempSync(join(tmpdir(), "reader-"));
const data = join(temp, "corpus.json");

async function fixtures() {
  const { notes } = await import(
    process.env.GIST_FIXTURES || "../../../docs/prototypes/07-render-markdown-notes/fixtures.js"
  );
  writeFileSync(data, JSON.stringify(notes.map((n) => n.body)));
  execFileSync(
    "cargo",
    ["test", "--locked", "--lib", "--manifest-path", join(base, "src-tauri/Cargo.toml"), "project_reader_corpus"],
    { env: { ...process.env, GIST_READER_CORPUS: data }, stdio: "inherit" },
  );
  execFileSync("bun", [join(__dirname, "locations.ts"), join(temp, "corpus.projected.json"), data], {
    stdio: "inherit",
  });
  const docs = JSON.parse(readFileSync(join(temp, "corpus.projected.json"), "utf8"));
  const records = {};
  for (let i = 0; i < notes.length; i++) {
    const id = "N" + (i + 1);
    records[id] = {
      ...notes[i],
      id,
      document: docs[i],
      sourceLabel: "Lecture 1",
      course: "CS1",
      record: i === 7 ? null : "R1",
      created: 123,
      snapshot: {
        name: "Lecture notes",
        body: "Hidden test prompt",
        instruction: "Private test",
        provider: "Offline",
        model: "Fixture",
      },
    };
  }
  records.N11 = { ...records.N1, id: "N11", document: null };
  return records;
}

async function check(browser, width, height, records) {
  const page = await browser.newPage({ viewport: { width, height }, offline: true });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("popup", () => errors.push("Popup"));
  page.on("request", (r) => {
    if (!r.url().startsWith("https://gist.test/")) errors.push(r.url());
  });
  await page.route("https://gist.test/**", (route) => {
    const file = new URL(route.request().url()).pathname;
    return route.fulfill({ path: join(base, "dist", file === "/" ? "index.html" : file) });
  });
  await page.addInitScript(installIpc);
  await page.addInitScript((values) => {
    window.readerFixtures = values;
    window.writes = [];
    async function save(text, html) {
      if (window.deny) throw Error("Denied");
      window.writes.push({ text, html });
    }
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: (text) => save(text),
        async write([item]) {
          if (item.types[0] !== "text/html") throw Error("Rich type must be first");
          await save(
            await (await item.getType("text/plain")).text(),
            await (await item.getType("text/html")).text(),
          );
        },
      },
    });
  }, records);
  await page.goto("https://gist.test");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const body = page.locator(".note-content");
  const wait = () => page.waitForSelector("[data-state=pending]", { state: "detached" });
  const last = () => page.evaluate(() => window.writes.at(-1));
  const open = async (i) => {
    await page.locator('[data-row-action="note:N' + i + '"]').click();
    await body.waitFor();
  };
  const back = () => button("← Notes").click();
  async function copy(format) {
    const count = await page.evaluate(() => window.writes.length);
    await button("Copy ⌄").click();
    await button("Copy as " + format).click();
    await page.waitForFunction((count) => window.deny || window.writes.length > count, count);
  }
  await page.locator("aside").getByRole("button", { name: "Notes", exact: true }).click();
  for (let i = 1; i <= 11; i++) {
    console.log(width, i);
    if (i === 11) await button("Next page").click();
    await open(i);
    const original = records["N" + i].body;
    await wait();
    assert(await page.locator(".preview").isVisible());
    assert.equal(await body.locator("math").count(), [3, 7, 0, 0, 0, 1, 1, 0, 0, 1, 0][i - 1]);
    assert.equal(await body.locator("svg").count(), i === 3 ? 2 : i === 5 ? 4 : 0);
    if (i === 1) {
      assert.equal(await body.locator("pre:has([class^=hljs])").count(), 6);
      await button("Copy ⌄").click();
      await page.keyboard.press("Escape");
      assert.equal(await page.locator(".reader-popup").count(), 0);
      assert.equal(await page.evaluate(() => document.activeElement.textContent), "Copy ⌄");
      await body
        .locator("h1")
        .first()
        .evaluate((h) => getSelection().selectAllChildren(h));
      assert(await page.evaluate(() => getSelection().toString().length));
      await button("Copy code").first().click();
      assert.equal((await last()).text, original.split("```python\n")[1].split("```")[0]);
      await page.screenshot({ path: join(temp, width + "-reader.png") });
    }
    if (i === 4) {
      const links = body.locator(".reader-link");
      const calls = () =>
        page.evaluate(() =>
          window.testLibrary.commands.filter((c) => c.command === "open_note_link").map((c) => c.args.url),
        );
      await links.first().focus();
      assert.deepEqual(await calls(), []);
      await page.keyboard.press("Enter");
      await links.last().click();
      assert.deepEqual(await calls(), ["https://example.org/study", "http://example.org/log"]);
      await page.evaluate(() => (window.denyLaunch = true));
      await links.first().click();
      await page.getByText("Could not open the browser.").waitFor();
    }
    if (i === 5) {
      await button("☰ Outline").click();
      await button("Worked examples (2)").press("Enter");
      const y = () =>
        body
          .locator("h3")
          .nth(1)
          .evaluate((n) => n.getBoundingClientRect().top);
      const old = await y();
      assert(old > 0 && old < height);
      await page.evaluate(() => window.testLibrary.arrival());
      await back();
      await open(5);
      await wait();
      assert(Math.abs(old - (await y())) < 3, "Section restored");
      await button("↑ Top").click();
      assert.equal(await body.evaluate((n) => n.scrollTop), 0);
    }
    if (i === 6) {
      const doc = records.N6.document;
      for (const needle of ["машинное обучение", "Градиент", "🌍", "é", "E=mc^2"]) {
        const index = Buffer.from(doc.readable).indexOf(needle);
        const run = doc.runs.find((r) => r.from <= index && index < r.to);
        const target = body.locator('[data-block="' + run.block + '"] [data-byte="' + run.node + '"]').last();
        if (needle === "E=mc^2") assert.equal(await target.locator("math").count(), 1);
        else assert((await target.textContent()).includes(needle));
      }
    }
    if (i === 8) await page.getByText("Source unavailable").waitFor();
    if (i === 9) {
      assert.equal(await body.locator("img,script,iframe,a,.reader-link").count(), 0);
      assert.equal(await page.evaluate(() => !!window.unsafe), false);
    }
    if (i === 10) {
      const table = body.locator('[aria-label="Table"]');
      await table.focus();
      await page.keyboard.press("ArrowRight");
      await page.waitForFunction(() => document.activeElement.scrollLeft > 0);
      await table.evaluate((n) => (n.scrollLeft = n.scrollWidth));
      assert(await body.evaluate((n) => n.clientWidth === n.scrollWidth && !window.scrollX));
    }
    if (i === 11) await page.getByText(/Preview unavailable. Showing/).waitFor();
    await button("Markdown").click();
    assert.equal(await body.textContent(), original);
    await copy("Markdown");
    assert.equal((await last()).text, original);
    await button("Preview").click();
    await copy("plain text");
    const plain = (await last()).text;
    await copy("formatted text");
    const rich = await last();
    assert.equal(rich.text, plain);
    assert.doesNotMatch(rich.html, /<(?:script|img|button|a |svg)|Hidden test prompt|Private test|Copy code/i);
    assert.doesNotMatch(plain, /Hidden test prompt|Private test|Copy code/);
    if (i === 4) assert(plain.includes("1. Retain the weekly daily baseline.\n  • Track drift by sensor."), plain);
    if (i === 4) assert.match(rich.html, /<table>.*<strong>|<strong>[\s\S]*<table>/);
    if (i === 1) {
      await page.evaluate(() => (window.deny = true));
      for (const f of ["plain text", "Markdown", "formatted text", "code"]) {
        if (f === "code") await button("Copy code").first().click();
        else await copy(f);
        await page.locator("dialog [role=alert]").waitFor();
        assert(await page.evaluate(() => getSelection().toString().length));
        await page.keyboard.press("Escape");
        await page.waitForSelector("dialog", { state: "detached" });
        assert.match(await page.evaluate(() => document.activeElement.textContent), /^Copy/);
      }
      await page.evaluate(() => (window.deny = false));
    }
    assert.equal(page.url(), "https://gist.test/");
    assert.deepEqual(errors, []);
    await back();
  }
  assert(
    await page.evaluate(
      () =>
        !window.testLibrary.commands.some((c) =>
          ["create_note", "enqueue", "check_connection"].includes(c.command),
        ),
    ),
  );
  await page.close();
}

(async () => {
  const records = await fixtures();
  const browser = await chromium.launch();
  try {
    for (const [w, h] of [
      [1200, 800],
      [800, 550],
    ])
      await check(browser, w, h, records);
  } finally {
    await browser.close();
  }
  console.log("Reader passed", temp);
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
