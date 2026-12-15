const assert = require("node:assert/strict");
const { join } = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require(process.env.GIST_PLAYWRIGHT_PATH || "playwright");

const root = pathToFileURL(join(__dirname, "index.html")).href;
const themes = ["Midnight", "Graphite", "Plum"];
const accents = ["Blue", "Lavender", "Pink", "Amber"];
const geometries = [[1200, 800], [800, 550]];
const variants = ["full", "compact"];

async function range(page, text) {
  try {
    await page.waitForFunction(expected => document.querySelector("[data-range]")?.textContent.trim() === expected, text);
  } catch (error) {
    const observed = await page.locator("[data-range]").first().textContent({ timeout: 500 }).catch(() => "no pager");
    throw new Error("Expected range " + text + ", saw " + observed, { cause: error });
  }
}

function chooseScenario(page, name) {
  return page.getByLabel("Scenario", { exact: true }).selectOption(name);
}

function section(page, label) {
  return page.getByRole("navigation", { name: "Sections" }).getByRole("button", { name: new RegExp(label) }).click();
}

async function simulate(page, label) {
  await page.getByRole("button", { name: "Simulate", exact: true }).click();
  await page.getByRole("button", { name: label, exact: true }).click();
}

async function go(page, variant, target, keyboard = false) {
  const control = variant === "full" ? page.getByRole("button", { name: "Go to page…" }) : page.getByRole("textbox", { name: "Page number", exact: true });
  if (keyboard) {
    await page.locator("#heading").focus();
    let reached = false;
    for (let index = 0; index < 120; index++) {
      await page.keyboard.press("Tab");
      reached = await control.evaluate(element => element === document.activeElement);
      if (reached) break;
    }
    assert.ok(reached, "Tab should reach the page jump from the section heading");
    assert.equal(await control.evaluate(element => getComputedStyle(element).outlineStyle), "solid");
  }
  if (variant === "full") {
    if (keyboard) await page.keyboard.press("Enter");
    else await control.click();
  } else if (!keyboard) await control.focus();
  const field = variant === "full" ? page.locator("#jump-input") : control;
  await field.press("ControlOrMeta+a");
  await field.pressSequentially(String(target));
  await field.press("Enter");
}

async function checkGeometry(page, height) {
  const result = await page.evaluate(() => {
    const get = selector => document.querySelector(selector);
    const box = selector => get(selector).getBoundingClientRect();
    const rows = box(".rows");
    const first = box("tbody tr");
    const intake = get(".intake-scroll");
    return {
      footerBottom: box(".pager").bottom,
      firstVisible: Math.min(first.bottom, rows.bottom) - first.top,
      horizontalOverflow: get(".page-pane").scrollWidth > get(".page-pane").clientWidth + 2,
      intakeScroll: intake.scrollHeight > intake.clientHeight,
      outOfBounds: [...get(".pager").querySelectorAll("button, input, select")].some(control => {
        const bounds = control.getBoundingClientRect();
        return bounds.left < 0 || bounds.right > innerWidth || bounds.bottom > innerHeight;
      }),
    };
  });
  assert.ok(result.footerBottom <= height && result.firstVisible >= 26, JSON.stringify(result));
  assert.ok(!result.horizontalOverflow && !result.outOfBounds, JSON.stringify(result));
  if (height === 550) assert.ok(result.intakeScroll, "Expanded intake scrolls independently");
}

async function visualMatrix(browser) {
  const verified = [];
  for (const [width, height] of geometries) {
    const page = await browser.newPage({ viewport: { width, height } });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(root);
    await range(page, "1–25 of 1,248");
    for (const variant of variants) {
      await page.locator('[data-variant="' + variant + '"]').click();
      await go(page, variant, 37, true);
      await range(page, "901–925 of 1,248");
      for (const theme of themes) {
        await page.getByLabel("Theme", { exact: true }).selectOption(theme);
        for (const accent of accents) {
          await page.getByLabel("Accent", { exact: true }).selectOption(accent);
          await checkGeometry(page, height);
          verified.push([variant, width + "x" + height, theme, accent]);
        }
      }
      const capture = name => page.screenshot({ path: join(__dirname, "screenshots", variant + "-" + width + "x" + height + "-" + name + ".png") });
      await page.getByLabel("Theme", { exact: true }).selectOption("Midnight");
      await page.getByLabel("Accent", { exact: true }).selectOption("Blue");
      await page.locator(".intake-scroll").evaluate(element => { element.scrollTop = 0; });
      await capture("normal");
      await chooseScenario(page, "boundary");
      await range(page, "1–25 of 51");
      await go(page, variant, 3);
      await range(page, "51–51 of 51");
      assert.equal(await page.getByRole("button", { name: "Next page", exact: true }).isDisabled(), true);
      await page.getByLabel("Theme", { exact: true }).selectOption("Graphite");
      await page.getByLabel("Accent", { exact: true }).selectOption("Lavender");
      await capture("boundary");
      await chooseScenario(page, "failure");
      await page.getByRole("alert").getByRole("button", { name: "Retry", exact: true }).waitFor();
      await page.getByLabel("Theme", { exact: true }).selectOption("Plum");
      await page.getByLabel("Accent", { exact: true }).selectOption("Amber");
      await capture("failure");
      await page.getByRole("button", { name: "Retry", exact: true }).click();
      await range(page, "1–25 of 1,248");
      await chooseScenario(page, "standard");
      await range(page, "1–25 of 1,248");
    }
    assert.deepEqual(errors, []);
    console.log("Verified geometry and keyboard page 37 at", width, height);
    await page.close();
  }
  assert.equal(verified.length, 48);
  console.log(verified.map(entry => entry.join(" / ")).join("\n"));
}

async function walkthrough(browser, variant) {
  const page = await browser.newPage({ viewport: { width: 800, height: 550 } });
  page.setDefaultTimeout(5000);
  const errors = [];
  const remoteRequests = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => { if (!request.url().startsWith("file:")) remoteRequests.push(request.url()); });
  await page.goto(root);
  await page.locator('[data-variant="' + variant + '"]').click();
  await range(page, "1–25 of 1,248");
  assert.ok(await page.getByRole("button", { name: "Previous page", exact: true }).isDisabled());
  await go(page, variant, 50);
  await range(page, "1,226–1,248 of 1,248");
  assert.ok(await page.getByRole("button", { name: "Next page", exact: true }).isDisabled());
  await go(page, variant, 7);
  await range(page, "151–175 of 1,248");
  const rows = page.getByRole("region", { name: "List rows" });
  const getScroll = () => rows.evaluate(element => element.scrollTop);
  await rows.evaluate(element => { element.scrollTop = 188; });
  const scroll = await getScroll();
  const entry = variant === "full" ? page.getByRole("button", { name: "Go to page…" }) : page.locator("#inline-page");
  await entry.focus();
  await go(page, variant, 99);
  await page.getByText("Enter a whole number from 1 to 50.").waitFor();
  await page.keyboard.press("Escape");
  await range(page, "151–175 of 1,248");
  assert.equal(await getScroll(), scroll);
  assert.ok(await entry.evaluate(element => element === document.activeElement));

  const doc = await rows.evaluate(element => {
    const clip = element.querySelector("thead").getBoundingClientRect().bottom;
    const bottom = element.getBoundingClientRect().bottom;
    return [...element.querySelectorAll("tr[data-row]")].find(row => {
      const box = row.getBoundingClientRect();
      return box.top >= clip && box.bottom <= bottom;
    }).dataset.row;
  });
  await page.locator('[data-row="' + doc + '"] button').click();
  await page.getByLabel("Reading view").waitFor();
  await page.locator(".reader").evaluate(reader => { reader.scrollTop = 120; });
  const readerScroll = await page.locator(".reader").evaluate(reader => reader.scrollTop);
  const title = await page.locator("h1").textContent();
  await simulate(page, "New job and transcript");
  await page.getByLabel("8 active jobs", { exact: true }).waitFor();
  assert.equal(await page.locator(".reader").evaluate(reader => reader.scrollTop), readerScroll);
  assert.equal(await page.locator("h1").textContent(), title);
  await page.getByRole("button", { name: "← Transcripts" }).click();
  await range(page, "151–175 of 1,249");
  assert.ok(await page.locator('[data-row="' + doc + '"] button').evaluate(element => element === document.activeElement));
  const restored = await getScroll();
  await section(page, "Notes");
  await range(page, "1–10 of 480");
  await section(page, "Transcripts");
  await range(page, "151–175 of 1,249");
  assert.equal(await getScroll(), restored);

  await chooseScenario(page, "standard");
  await range(page, "1–25 of 1,248");
  await go(page, variant, 7);
  await range(page, "151–175 of 1,248");
  await page.getByLabel("Rows per page", { exact: true }).selectOption("50");
  await range(page, "151–200 of 1,248");
  assert.ok(await page.locator('[data-row="transcript:R0151"]').isVisible());
  await page.getByLabel("Filter by course").selectOption("ML-201");
  await range(page, "1–11 of 11");
  await page.getByLabel("Filter by course").selectOption("");
  await range(page, "1–50 of 1,248");
  await page.getByLabel("Rows per page", { exact: true }).selectOption("10");
  await range(page, "1–10 of 1,248");
  await rows.getByRole("button").first().click();
  await range(page, "1–5 of 12");
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await range(page, "6–10 of 12");
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await range(page, "11–12 of 12");
  await rows.getByRole("button").last().click();
  await page.getByRole("button", { name: "← Transcript", exact: true }).click();
  await range(page, "11–12 of 12");
  await section(page, "Notes");
  await range(page, "1–10 of 480");
  await page.getByLabel("Rows per page", { exact: true }).selectOption("25");
  await range(page, "1–25 of 480");
  await go(page, variant, 7);
  await range(page, "151–175 of 480");
  await page.getByRole("button", { name: "＋ New note" }).click();
  await page.getByLabel("Find a transcript by title or course").fill("Optimization lecture");
  await page.getByRole("button", { name: /Optimization lecture.*R0151/ }).click();
  assert.ok(await page.getByText(/Selected: Optimization lecture.*R0151/).isVisible());
  await section(page, "Processing");
  await range(page, "1–25 of 1,248");
  await page.getByRole("button", { name: "Active jobs · 7", exact: true }).click();
  await range(page, "1–7 of 7");
  await page.getByRole("button", { name: "All jobs", exact: true }).click();
  await range(page, "1–25 of 1,248");
  await go(page, variant, 13);
  await range(page, "301–325 of 1,248");
  const combined = page.locator('[data-row="job:J0308"]');
  await combined.getByRole("button", { name: "Open transcript" }).click();
  assert.ok(await page.getByText(/R0308/, { exact: false }).isVisible());
  await page.getByRole("button", { name: "← Processing", exact: true }).click();
  await range(page, "301–325 of 1,248");
  await combined.getByRole("button", { name: "Open note" }).click();
  assert.ok(await page.getByRole("button", { name: "Open source transcript" }).isVisible());
  await simulate(page, "Restart session");
  await range(page, "1–10 of 1,248");
  await section(page, "Notes");
  await range(page, "1–25 of 480");

  await chooseScenario(page, "boundary");
  await range(page, "1–25 of 51");
  await go(page, variant, 3);
  await range(page, "51–51 of 51");
  await simulate(page, "Remove last matching row");
  await range(page, "26–50 of 50");
  await simulate(page, "Empty this collection");
  await page.getByText("This collection is empty.").waitFor();
  assert.ok(await page.getByRole("button", { name: "Next page", exact: true }).isDisabled());

  await chooseScenario(page, "race");
  await range(page, "1–25 of 1,248");
  for (const fail of [false, true]) {
    if (fail) await simulate(page, "Fail next request");
    await go(page, variant, 2);
    await go(page, variant, 3);
    await range(page, "51–75 of 1,248");
    await page.waitForTimeout(1325);
    await range(page, "51–75 of 1,248");
    assert.equal(await page.getByText("Could not load this page.").count(), 0);
  }
  await simulate(page, "Fail current request");
  await page.getByRole("alert").getByRole("button", { name: "Retry", exact: true }).click();
  await range(page, "51–75 of 1,248");

  await chooseScenario(page, "search");
  await range(page, "1–25 of 1,248");
  const search = page.getByRole("searchbox");
  await search.fill("Gradient descent");
  await range(page, "1–25 of 70");
  await rows.focus();
  await page.keyboard.press("ControlOrMeta+a");
  await page.getByText("25 selected", { exact: true }).waitFor();
  await page.getByRole("button", { name: /Select all 70 matches/ }).click();
  await page.getByText("70 selected", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Move to Trash", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel", exact: true }).click();
  await range(page, "1–25 of 70");
  await search.fill("zz-absent");
  await page.getByText("No matches. Change or clear the current filters.").waitFor();
  assert.equal(await page.getByText("70 selected", { exact: true }).count(), 0);
  await search.press("ControlOrMeta+a");
  assert.equal(await search.evaluate(field => field.selectionEnd - field.selectionStart), 9);
  await chooseScenario(page, "trash");
  await range(page, "1–25 of 64");
  await page.getByLabel("Rows per page", { exact: true }).selectOption("10");
  await range(page, "1–10 of 64");
  await rows.focus();
  await page.keyboard.press("ControlOrMeta+a");
  await page.getByText("10 selected", { exact: true }).waitFor();
  await page.getByRole("button", { name: /Select all 64 matches/ }).click();
  await page.getByText("64 selected", { exact: true }).waitFor();
  await page.getByRole("searchbox").fill("spectral");
  await page.waitForFunction(() => document.querySelector(".rows").getAttribute("aria-busy") === "false");
  assert.equal(await page.getByText("64 selected", { exact: true }).count(), 0);
  assert.deepEqual(errors, []);
  assert.deepEqual(remoteRequests, []);
  console.log("Verified walkthrough for", variant);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.GIST_CHROME_PATH || undefined,
    args: ["--disable-background-networking"],
  });
  try {
    console.log("Chromium", browser.version());
    await visualMatrix(browser);
    for (const variant of variants) await walkthrough(browser, variant);
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
