// Run against the built, patched client. All requests stay in Playwright.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");

async function check(browser) {
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const dist = path.resolve(process.argv[2] || "dist");
  let content, prompt, records = 0, categories = 0;
  let failCategories = false;
  const queries = [];
  await page.route("**/*", route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== "https://reeltext.test") return route.abort();
    if (url.pathname === "/api/categories") {
      categories++;
      return failCategories ? route.fulfill({ status: 500 }) :
        route.fulfill({ json: [{ id: "c1", name: "Курс" }] });
    }
    if (url.pathname === "/api/transcription/t05") {
      queries.push(url.searchParams.get("textOnly"));
      if (++records === 1) return route.fulfill({ status: 503 });
      if (content === undefined) return route.fulfill({ status: 404, json: {} });
      return route.fulfill({ json: { id: "t05", fileName: "Lecture.wav", content } });
    }
    if (url.pathname === "/api/transcription" && req.method() === "POST") {
      prompt = req.postDataJSON();
      return route.fulfill({ json: { message: "Подготовленный промпт" } });
    }
    if (url.pathname === "/transcription/t05") {
      return route.fulfill({ path: path.join(dist, "index.html") });
    }
    if (url.pathname.startsWith("/assets/")) {
      return route.fulfill({ path: path.join(dist, url.pathname) });
    }
    return route.abort();
  });
  await page.addInitScript(() => {
    localStorage.setItem("transcription_detail_form", JSON.stringify({ categoryId: "c1" }));
    Object.defineProperty(navigator, "clipboard", {value: {
      writeText: text => new Promise((resolve, reject) => {
        window.write = { text, resolve, reject };
      }),
    }});
  });
  const button = name => page.getByRole("button", { name });
  const open = async shape => {
    content = shape;
    await page.goto("https://reeltext.test/transcription/t05");
    await page.getByRole("heading", { name: "Lecture.wav" }).waitFor();
  };
  await open({ transcription: "Первый второй", language: "ru" });
  assert.equal(records, 2);
  await page.getByText("Первый второй", {exact:true}).waitFor();
  const copy = button("Скопировать текст");
  await copy.click();
  assert.equal(await page.evaluate(() => window.write.text), "Первый второй");
  assert.equal(await page.getByText("Текст скопирован").count(), 0);
  await page.evaluate(() => window.write.resolve());
  await page.getByText("Текст скопирован").waitFor();
  await button("Получить промпт").click();
  await page.getByText("Подготовленный промпт", {exact:true}).waitFor();
  assert.deepEqual(prompt, { transcriptionId:"t05", categoryId:"c1", language:"ru",
    topic_tags:[], audience_level:"beginner", variants:1 });
  categories = 0;
  failCategories = true;
  await open({ transcription: [{text:"First",start:0}, {}, {text:"second"}] });
  await copy.click();
  assert.equal(await page.evaluate(() => window.write.text), "First  second");
  await page.evaluate(() => window.write.reject(new DOMException("Denied","NotAllowedError")));
  await page.getByText(/Не удалось скопировать/).waitFor();
  assert.equal(await page.getByText("Текст скопирован").count(), 0);
  assert.equal(await page.getByText("First second", {exact:true}).textContent(), "First  second");
  await page.waitForResponse(r => r.url().endsWith("/api/categories") && categories === 2)
    .catch(error => { if (categories !== 2) throw error; });
  assert.equal(categories, 2);
  assert(await button("Получить промпт").isVisible());
  failCategories = false;
  for (const shape of [null, {}, { transcription: [] }, { transcription: [null, {text:4}] }]) {
    await open(shape);
    await page.getByText("Текст недоступен").waitFor();
    assert(await copy.isDisabled());
  }
  content = undefined;
  const before = records;
  const missing = page.waitForResponse(r => r.url().includes("/api/transcription/t05")
    && r.status() === 404 && records === before + 2);
  await page.goto("https://reeltext.test/transcription/t05");
  await missing;
  await button("Получить промпт").waitFor();
  assert.equal(await copy.count(), 0);
  assert.equal(await page.getByText(/запись не найдена|транскрипция не найдена/i).count(), 0);
  assert(queries.every(value => value === "true"));
  console.log("T05 passed: projection, raw segments, retries, prompt, copy, denial, unusable records, 404");
}

(async () => {
  const browser = await chromium.launch();
  try { await check(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
