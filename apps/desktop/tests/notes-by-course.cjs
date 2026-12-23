const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext } = require("node:vm");

// Map the approved synthetic library to command DTOs. The app supplies all UI.
function seed() {
  const script = readFileSync(join(__dirname,"../../../docs/prototypes/09-notes-by-course/fixtures.js"),"utf8");
  const { sources, notes } = runInNewContext(script+"\nlibrary()");
  const newest = (a,b) => b.created-a.created || b.id.localeCompare(a.id);
  const records = sources.sort(newest).map(r=>({ ...r, name:r.title, created:r.created/1000 }));
  const profile = { configured:true, name:"Mock provider", model:"study-v1", output_limit:16384, url:"offline" };
  const prompts = [{ id:"summary", name:"Summary", body:"Summarize the main conclusions in plain language.", primary:true }];
  return { records, profile, prompts,
    notes:notes.sort(newest).map(n=>({ ...n, record:n.source || null, sourceLabel:n.label, created:n.created/1000,
      preview:n.excerpt, model:profile.model, provider:profile.name })) };
}

module.exports = async function checkCourses(browser,width,height,installIpc) {
  const p = await browser.newPage({viewport:{width,height},offline:true});
  p.setDefaultTimeout(3500);
  const errors = [];
  p.on("pageerror",error=>errors.push(error.message));
  await p.route("**/*",route=>{
    const url=new URL(route.request().url());
    assert.equal(url.host,"gist.test");
    return route.fulfill({ path:join(__dirname,"../dist",url.pathname==="/"?"index.html":url.pathname) });
  });
  const fixtures=seed();
  await p.addInitScript(installIpc,fixtures);
  await p.goto("http://gist.test");
  const button = name=>p.getByRole("button",{name,exact:typeof name==="string"});
  const nav = name=>p.locator("aside").getByRole("button",{name,exact:true}).click();
  const key = value=>p.keyboard.press(value);
  const rows = p.locator(".collection-rows");
  const range = value=>p.waitForFunction(text=>document.querySelector('.collection-rows[aria-busy=false]') &&
    document.querySelector(".collection-range")?.textContent.split(". Page")[0]===text,value);
  const ids = ()=>p.locator("tbody tr").evaluateAll(els=>els.map(e=>e.dataset.rowId));
  const focus = locator=>locator.evaluate(el=>document.activeElement===el);
  const calls = ()=>p.evaluate(()=>window.testLibrary.calls);
  const delay = (command,wait=0,fail=false)=>p.evaluate(options=>window.testLibrary.delay=options,{command,wait,fail});
  const course = async code=>{
    const trigger = p.locator("main").getByRole("button",{name:/^Course ·/});
    await trigger.click();
    if (code) await p.getByRole("combobox",{name:"Course",exact:true}).fill(code);
    await key("Enter");
    if (code) await key("Escape");
    assert(await focus(trigger));
  };
  const screenshot = async state=>{
    assert(await p.evaluate(()=>["html","main",".collection-rows",".collection-pager",".composer-columns",".source-list"]
      .every(selector=>{const el=document.querySelector(selector);return !el||el.scrollWidth<=el.clientWidth+1;})));
    if (!process.env.GIST_SCREENSHOTS) return;
    await p.mouse.move(2,2);
    await p.screenshot({path:join(process.env.GIST_SCREENSHOTS,`notes-${width}x${height}-${state}.png`)});
  };
  const open = button("New note"), submit=button("Create note →");
  const search = p.getByRole("textbox",{name:"Source transcript"});
  const choices = p.locator(".source-list button");
  const cancel = async()=>{
    await button("Cancel").click();
    await rows.locator("tbody, .collection-empty").waitFor();
    assert(await focus(open));
  };
  await range("1–25 of 50");
  await p.getByPlaceholder("lecture, notes").fill("keep my tags");
  await p.getByRole("checkbox",{name:"Create a note after transcription"}).check();
  await p.locator("#intake textarea").fill("Keep this instruction");
  await course("BIO210");
  await range("1–14 of 14");
  await nav("Notes");
  await range("1–10 of 52");
  await screenshot("normal");
  assert.deepEqual((await ids()).slice(0,3),["N050","N049","T001"]);
  const first=p.locator('[data-row-action="note:N050"]');
  await rows.focus(); await key("Tab"); assert(await focus(first));
  assert.match(await p.locator(".note-preview").innerText(),/Breadth-first/);
  assert.match(await first.innerText(),/Graph search quiz/);
  assert.match(await first.innerText(),/Graph traversal/);
  await screenshot("focus");
  await key("Escape"); await button("Page 3").click();
  await course("CS101"); await course("MATH204"); await range("1–10 of 34");
  assert.equal(await p.locator(".shortcut[aria-pressed=true]").count(),2);
  await button(/^Sort by ·/).click();await key("ArrowDown");await key("Enter");
  await p.locator('[data-row-id="N002"]').waitFor();
  await button("Page 2").click();await range("11–20 of 34");
  const selected=p.locator('[data-row-action="note:N029"]');
  await selected.scrollIntoViewIfNeeded();await selected.focus();
  const scroll=await rows.evaluate(el=>el.scrollTop);
  await key("Enter");
  await p.locator(".note-content h2").waitFor();
  await p.locator(".note-info summary").click();
  assert.match(await p.locator(".note-info details").innerText(),/Mock provider · study-v1/);
  await key("Escape");
  await p.locator(".note-content").evaluate(el=>el.scrollTop=245);
  await p.evaluate(()=>window.testLibrary.emit("jobs-changed"));
  await p.waitForTimeout(100);
  assert.equal(await p.locator(".note-content").evaluate(el=>el.scrollTop),245);
  await button("← Notes").click();await range("11–20 of 34");
  assert(await focus(selected));assert.equal(await rows.evaluate(el=>el.scrollTop),scroll);
  assert.match(await button(/^Sort by ·/).innerText(),/Oldest/);
  await open.click();
  await button(/T001$/).click();await submit.waitFor();
  await p.waitForFunction(()=>!document.querySelector(".composer .primary").disabled);
  await course("CS101");
  assert(await submit.isDisabled());assert.equal(await choices.count(),14);
  await search.focus();await key("Enter");await key("Control+Enter");
  assert.deepEqual(await calls(),[]);
  assert(await p.evaluate(()=>!window.testLibrary.commands.some(c=>c.command==="create_note")));
  await cancel();await range("11–20 of 34");assert.equal(await rows.evaluate(el=>el.scrollTop),scroll);
  await nav("ART105");await range("0 of 0");
  assert.match(await rows.innerText(),/No notes for ART105/);
  await screenshot("empty");
  await open.click();await choices.first().waitFor();
  assert.equal(await choices.count(),8);assert((await choices.allInnerTexts()).every(s=>s.includes("ART105")));
  await button(/T008$/).click();await p.getByText(/Transcript unavailable/).waitFor();assert(await submit.isDisabled());
  await button(/T004$/).click();await p.locator(".chosen-source .badge").waitFor();
  await screenshot("composer");await cancel();
  await nav("Transcripts");await range("1–14 of 14");
  assert.equal(await p.locator("#intake textarea").inputValue(),"Keep this instruction");
  assert.equal(await p.getByPlaceholder("lecture, notes").inputValue(),"keep my tags");
  assert.match(await button(/^Course code ·/).innerText(),/BIO210/);
  await nav("Notes");await range("0 of 0");
  await course("Y"); // No matching code must leave the empty course unchanged.
  await range("0 of 0");await course("");await range("1–10 of 52");
  for (const id of ["N000","N099"]) {
    await p.locator('[data-row-action="note:'+id+'"]').click();
    await p.getByText("Source unavailable",{exact:true}).waitFor();
    assert((await p.locator(".note-content").innerText()).includes(fixtures.notes.find(n=>n.id===id).preview));
    await p.locator(".note-info summary").click();
    assert.match(await p.locator(".note-info details").innerText(),id==="N000"?/HIST110 · Summary/:/Unknown course/);
    assert(await button("Create another note").isDisabled());
    await button("← Notes").click();await range("1–10 of 52");
  }
  await course("HIST110");await range("1–1 of 1");assert.deepEqual(await ids(),["N000"]);
  await open.click();await p.getByText(/No matching transcripts/).waitFor();await cancel();
  for(const fail of [false,true]) {
    await delay("collection_page",350,fail);await nav("CS101");await nav("MATH204");
    await range("1–10 of 16");await p.waitForTimeout(400);await range("1–10 of 16");
    assert.equal(await p.locator(".collection-status").count(),0);
    assert((await p.locator(".course-cell").allTextContents()).every(value=>value==="MATH204"));
  }
  await delay("collection_page",0,true);await button("Page 2").click();
  await button("Retry").waitFor();await screenshot("failure");
  await button("Retry").focus();await key("Enter");await range("11–16 of 16");
  await nav("CS101");await range("1–10 of 18");
  await open.click();await choices.first().waitFor();
  await delay("note_source",450);
  await button(/T001$/).click();assert(await submit.isDisabled());
  await delay("note_sources_page",350,true);await course("MATH204");await course("CS101");
  await p.waitForTimeout(500);assert(await submit.isDisabled());assert.equal(await choices.count(),14);
  assert((await choices.allInnerTexts()).every(s=>s.includes("MATH204")));
  await delay("note_sources_page",0,true);await search.fill("Лекция 1");
  await button("Retry").click();await button(/T040$/).waitFor();
  await delay("note_source",0,true);await button(/T040$/).click();await button("Retry").click();
  await p.locator(".chosen-source .badge").waitFor();
  await course("");await button(/T039$/).waitFor();assert.equal(await choices.count(),2);
  await search.fill("");await button("Next").click();await button(/T039$/).waitFor();
  await search.fill("absent");await p.getByText(/No matching transcripts/).waitFor();assert(await submit.isEnabled());
  await cancel();await range("1–10 of 18");
  assert.deepEqual(await calls(),[]);
  await open.click();await search.fill("Лекция 1");await button(/T039$/).click();
  assert.equal(await choices.count(),1);
  await p.locator(".composer textarea").fill("Exam review");
  await delay("create_note",200);
  await submit.focus();await key("Enter");await key("Enter");
  await p.getByRole("heading",{name:"Processing"}).waitFor();
  const sent=await calls();assert.equal(sent.length,1);assert.equal(sent[0].id,"T039");
  assert.match(sent[0].speech,/Session T039/);assert.equal(sent[0].snapshot.instruction,"Exam review");
  assert.deepEqual(Object.keys(sent[0].snapshot).sort(),["body","instruction","model","name","output_limit","provider"]);
  await nav("Notes");await range("1–10 of 19");await nav("MATH204");await range("1–10 of 16");
  await nav("Transcripts");await rows.locator(".row-link").first().click();await button("Create note").click();
  await p.locator(".chosen-source .badge").waitFor();
  assert.match(await p.locator(".chosen-source").innerText(),/BIO210/);assert.equal((await calls()).length,1);
  await submit.click();await p.getByRole("heading",{name:"Processing"}).waitFor();
  assert.equal((await calls())[1].id,"T003");
  await nav("Notes");await range("1–10 of 16");await course("");await range("1–10 of 54");
  await nav("ART105");await range("0 of 0");
  await open.click();await button(/T004$/).click();await submit.click();
  await p.getByRole("heading",{name:"Processing"}).waitFor();
  await nav("Notes");await range("1–1 of 1");assert.deepEqual(await ids(),["J3"]);
  await p.locator('[data-row-action="note:J3"]').click();
  await p.locator(".note-content h2").waitFor();
  assert((await p.locator(".note-content").innerText()).includes(fixtures.records.find(r=>r.id==="T004").point));
  await button("← Notes").click();await range("1–1 of 1");
  await open.click();await button(/T004$/).click();await p.locator(".chosen-source .badge").waitFor();
  await p.evaluate(()=>window.testLibrary.records.find(r=>r.id==="T004").speech="");
  await submit.click();await p.locator(".composer [role=alert]").waitFor();
  assert(await submit.isDisabled());assert.equal((await calls()).length,3);
  await cancel();
  await p.evaluate(()=>{window.testLibrary.noteRows.splice(0);window.testLibrary.emit("jobs-changed");});
  await range("0 of 0");assert(await open.isVisible());await nav("ART105");await p.getByText(/No notes for ART105/).waitFor();
  assert.deepEqual(errors,[]);
  console.log("Notes by course",width,height,"passed");
  await p.close();
};

// Bundle the same built UI and simulated commands for offline owner review.
if (require.main === module) {
  const { mkdirSync, writeFileSync } = require("node:fs");
  const { installIpc } = require("./library-pagination.cjs");
  const dist = join(__dirname, "../dist");
  const target = join(__dirname, "../src-tauri/target");
  const read = path => readFileSync(join(dist, path), "utf8");
  const html = read("index.html")
    .replace("<title>Gist</title>", `<title>Gist · Offline review · Simulated provider</title>
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data:">`)
    .replace(/<link rel="stylesheet"[^>]+href="([^"]+)">/, (_, path) => {
      const css = read(path).replace(/\/assets\/[\w.-]+\.woff2/g, font =>
        "data:font/woff2;base64," + readFileSync(join(dist, font)).toString("base64"));
      return `<style>${css}</style>`;
    })
    .replace(/<script type="module"[^>]+src="([^"]+)"><\/script>/, (_, path) => {
      const setup = `(${installIpc})(${JSON.stringify(seed())});
        const observer = new MutationObserver(() => {
          const notes = [...document.querySelectorAll("aside button")].find(el => el.textContent.trim() === "Notes");
          if (notes) { observer.disconnect(); notes.click(); }
        });
        observer.observe(document.documentElement, {subtree:true, childList:true});`;
      const safe = script => script.replace(/<\/script/gi, "<\\/script");
      return `<script>${safe(setup)}</script><script type="module">${safe(read(path))}</script>`;
    });
  mkdirSync(target, {recursive:true});
  const file = join(target, "notes-course-preview.html");
  writeFileSync(file, html);
  console.log(file);
}
