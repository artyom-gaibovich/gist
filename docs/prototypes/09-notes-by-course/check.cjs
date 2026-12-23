// Offline browser review. Run from any directory with Playwright available.
const assert = require("node:assert/strict");
const {join} = require("node:path");
const {pathToFileURL} = require("node:url");
const {chromium} = require(process.env.GIST_PLAYWRIGHT_PATH || "playwright");
const url = pathToFileURL(join(__dirname,"index.html")).href;
const sizes = [[1200,800],[800,550]];
const themes = ["Midnight","Graphite","Plum"], accents = ["Blue","Lavender","Pink","Amber"];
const ordered = ("002 003 005 006 008 009 011 012 014 015 017 018 020 021 023 024 026 027 029 030 " +
  "032 033 035 036 038 039 041 042 044 045 047").split(" ").map(n=>"N"+n).concat("T001","N049","N050");

async function geometry(page) {
  const issues = await page.evaluate(()=>{
    const problems=[];
    for (const element of document.querySelectorAll("html,body,#root,main,.collection-pane,.collection-rows,.collection-pager,.collection-controls,#review,.compose,.compose section,.list,.document,aside,td,th")) {
      if (element.scrollWidth>element.clientWidth+1) problems.push([element.className||element.tagName,element.scrollWidth,element.clientWidth]);
    }
    const bar=document.querySelector("#review").getBoundingClientRect();
    for (const element of document.querySelectorAll("#new,#order,#course,.collection-pager,#local,#search,#cancel,#review")) {
      const r=element.getBoundingClientRect();
      if (r.x<0||r.right>innerWidth||r.y<0||r.bottom>(element.id==="review"?innerHeight:bar.top)) problems.push(element.outerHTML.slice(0,100));
    }
    return problems;
  });
  assert.deepEqual(issues,[]);
}
async function walkthrough(p,v,size) {
  const click = selector=>p.click(selector), key=k=>p.keyboard.press(k), focus=()=>p.evaluate(()=>document.activeElement.id);
  const preset = n=>p.selectOption("#scenario",String(n));
  const read = selector=>p.innerText(selector);
  const range = async expected=>assert.equal(await read(".collection-range"),expected);
  const ids = ()=>p.locator("tbody tr").evaluateAll(rows=>rows.map(r=>r.dataset.row));
  const requests = ()=>p.evaluate(()=>db.calls);
  const scroll = ()=>p.locator(".collection-rows").evaluate(el=>el.scrollTop);
  const shortcut = code=>click('[data-code="'+code+'"]');
  const simulate = async action=>{ await click("#simulate");await click('[data-sim="'+action+'"]'); };
  const course = async (value,local=false)=>{
    await click(local?"#local":"#course");
    if (value) await p.fill("#picker input",value);
    await key("Enter"); if (value) await key("Escape");
    assert.equal(await focus(),local?"local":"course");
  };
  const visibleFocus = async()=>assert.equal(await p.evaluate(()=>getComputedStyle(document.activeElement).outlineStyle),"solid");
  const source = id=>click('[data-id="'+id+'"]');
  await p.goto(url+"?variant="+v);
  assert.equal(await p.locator("table."+v).count(),1);
  await key("ArrowRight"); await p.reload();
  assert.equal(await p.locator("table."+v).count(),0);
  await key("ArrowLeft");
  assert.equal(await p.locator("table."+v).count(),1);
  await range("1–10 of 52");
  assert.deepEqual((await ids()).slice(0,3),["N050","N049","T001"]);
  await p.focus("#order"); await key("Tab"); await key("Tab");
  assert.equal(await focus(),"row-N050"); await visibleFocus();
  assert.match(await read(".peek"),/disconnected network/);
  assert.match(await read(".peek"),/Practice questions/);
  await key("Enter"); assert.match(await read("article"),/Breadth-first/);
  await click("#source"); assert.match(await read("#linked"),/1–5 of 6/);
  await click("#more"); await click("#link-N006"); await click("#back");
  assert.match(await read("#linked"),/6–6 of 6/);
  await click("#back"); await click("#back"); assert.equal(await focus(),"row-N050");

  await preset(1); await range("21–30 of 52");
  await course("cs101"); await range("1–10 of 18");
  await course("math204"); await range("1–10 of 34");
  assert.equal(await p.locator(".shortcut[aria-pressed=true]").count(),2);
  await click("#order"); await key("ArrowDown"); await key("Enter");
  assert.equal(await focus(),"order");
  for (let i=0;i<2;i++) {
    const seen=[];
    for (let page=1;page<=4;page++) {
      await click("#page"+page); seen.push(...await ids());
      await range(((page-1)*10+1)+"–"+Math.min(page*10,34)+" of 34");
    }
    assert.deepEqual(seen,ordered);
  }
  await shortcut("ART105"); await range("0 of 0");
  assert.match(await read(".collection-empty"),/ART105/);
  await click("#new"); assert.match(await read("#local"),/ART105/);
  assert.deepEqual(await p.locator("[data-id]").evaluateAll(rows=>rows.map(r=>r.dataset.id)),["T004","T008","T012","T016","T020","T024","T028","T032"]);
  await source("T008"); assert(await p.isDisabled("#create")); await source("T004"); await click("#create");
  assert.equal((await requests()).length,1); await click("#return"); await range("1–1 of 1");
  assert.deepEqual(await ids(),["J001"]); await course("");await range("1–10 of 53");

  await preset(2);await click("#transcripts");await p.fill("#instruction","Preserve draft!");
  await click("#notes");await click("#new");await click("#cancel");await click("#transcripts");
  await range("11–14 of 14");assert.equal(await p.inputValue("#instruction"),"Preserve draft!");
  assert.equal(await p.inputValue("#code"),"BIO210");assert(await p.isChecked("#opt"));
  assert.match(await read("#order"),/Oldest/);
  await click(".row-link");await click("#direct");
  assert.match(await read("#selected"),/BIO210/);assert.equal((await requests()).length,0);
  await click("#create");await click("#return");await range("0 of 0");assert.match(await read("#course"),/ART105/);

  await preset(3);await click("#new");await p.fill("#search","лекция 1");
  assert.equal(await p.locator("[data-id]").count(),1);await source("T039");assert.match(await read("#selected"),/CS101/);
  await course("",true);assert.equal(await p.locator("[data-id]").count(),2);
  await p.fill("#search","");await click("#nextSource");assert.equal(await p.locator("[data-id=T040]").count(),1);
  await p.fill("#search","not found");assert.match(await read("#choices"),/No matching/);assert(await p.isEnabled("#create"));
  await p.fill("#instructions","Short answer");await click("#create");
  const calls=await requests();assert.equal(calls.length,1);assert.equal(calls[0].source,"T039");
  assert.match(calls[0].speech,/Session T039/);assert.equal(calls[0].instruction,"Short answer");
  await click("#return");await range("1–10 of 19");assert.equal((await ids())[0],"J001");
  await shortcut("MATH204");await range("1–10 of 16");assert(!(await ids()).includes("J001"));
  await course("");await range("1–10 of 53");assert.equal((await ids())[0],"J001");

  await preset(4);await course("CS101",true);assert(await p.isDisabled("#create"));
  assert.match(await read("#selected"),/outside/);assert.equal(await p.locator("[data-id]").count(),14);
  await click("#cancel");assert.equal(await focus(),"new");await range("11–20 of 34");
  assert.equal((await requests()).length,0);
  await preset(5);await p.locator("#row-N029").scrollIntoViewIfNeeded();
  await p.focus("#row-N029");const offset=await scroll();await key("Enter");
  assert.match(await read(".document"),/Mock provider/); await key("Enter");
  await range("11–20 of 34");assert.equal(await scroll(),offset);assert.equal(await focus(),"row-N029");await visibleFocus();
  assert.deepEqual(await ids(),ordered.slice(10,20));
  await preset(6);assert.deepEqual((await ids()).slice(0,2),["N000","N099"]);
  for (const id of ["N000","N099"]) {
    await click("#row-"+id);assert(await p.isDisabled("#source"));assert.match(await read("article"),/ledgers|Interview/);
    await click("#back");
  }
  await course("hist");await range("1–1 of 1");assert.deepEqual(await ids(),["N000"]);
  await click("#new");assert.equal(await p.locator("[data-id]").count(),0);await click("#cancel");

  await preset(7);await shortcut("MATH204");await range("1–10 of 16");
  await simulate("late");await shortcut("CS101");await shortcut("MATH204");
  await p.waitForTimeout(3100);await range("1–10 of 16");assert.equal((await ids())[0],"N047");
  assert.equal(await p.locator("[role=alert]").count(),0);
  await click("#new");await simulate("error");await p.fill("#search","vector");
  await p.focus("#retrySource");await key("Enter");assert.match(await read("#choices"),/Vector spaces/);
  await p.fill("#search","");await simulate("slow");await source("T002");assert(await p.isDisabled("#create"));
  await simulate("late");await course("CS101",true);await course("MATH204",true);
  await p.waitForTimeout(3100);assert(await p.isDisabled("#create"));assert.equal(await p.locator("[data-id]").count(),14);
  assert.equal(await p.locator("[data-id=T002]").count(),0);assert.equal(await p.locator("[role=alert]").count(),0);
  await source("T001");await simulate("loss");await click("#create");assert(await p.isDisabled("#create"));
  assert.equal((await requests()).length,0);
  await preset(9);await p.focus("#retry");await key("Enter");await range("11–16 of 16");
  await preset(10);await range("0 of 0");await click("#new");assert.equal(await p.locator("[data-id]").count(),25);
  await preset(0);await p.uncheck("#rail");assert(await p.isHidden("aside"));
  await p.focus("#new");await key("Tab");await visibleFocus();await key("Enter");await p.keyboard.type("math");
  await key("Enter");await key("Escape");assert.equal(await focus(),"course");await visibleFocus();
  await key("Tab");await key("Enter");await key("ArrowDown");await key("Enter");
  assert.match(await read("#order"),/Oldest/);await range("1–10 of 16");
  for(let i=0;i<23 && await focus()!=="jump";i++) await key("Tab");
  assert.equal(await focus(),"jump");await visibleFocus();await key("Enter");await p.fill("#number","2");await key("Enter");
  await range("11–16 of 16");await geometry(p);await p.selectOption("#size","25");await range("1–16 of 16");
  await p.check("#rail");await click("#reset");
  console.log(v,size,"09.1–09.7, keyboard and sidebar-free checks passed");
}

async function run(){
  const browser=await chromium.launch({args:["--single-process","--in-process-gpu","--disable-gpu"]});
  const errors=[];
  try {
    const p=await browser.newPage({offline:true});
    p.setDefaultTimeout(2500);
    p.on("pageerror",error=>{errors.push(error.message);console.error(error);});
    p.on("request",r=>{if (!r.url().startsWith("file:")) errors.push(r.url());});
    console.log("Chromium",browser.version());
    await p.goto(url);
    assert.equal(await p.locator("tbody tr").count(),10);
    for(const [width,height] of sizes) {
      await p.setViewportSize({width,height});
      for(const v of ["A","B"]){
        await walkthrough(p,v,width);
        if (!process.env.FLOW_ONLY) await captures(p,v,width,height);
        assert.deepEqual(errors,[]);
      }
    }
  } finally {await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});

async function captures(p,v,width,height) {
  const size=width+"x"+height;
  const shot=async label=>{
    await p.mouse.move(2,2);
    await geometry(p);
    await p.screenshot({path:join(__dirname,"screenshots",v+"-"+size+"-"+label+".png")});
  };
  const colors=async(theme,accent)=>{
    await p.selectOption("#theme",theme);await p.selectOption("#accent",accent);
  };
  const matrix=new Set();
  for(const theme of themes) for(const accent of accents) {
    await colors(theme,accent);
    await p.focus("#order");await p.keyboard.press("Tab");await p.keyboard.press("Tab");
    assert.equal(await p.evaluate(()=>document.activeElement.id),"row-N050");
    const appearance=await p.evaluate(()=>{
      const style=getComputedStyle(document.activeElement);
      return [style.outlineStyle,style.outlineColor,getComputedStyle(document.documentElement).backgroundColor];
    });
    assert.equal(appearance[0],"solid");matrix.add(appearance.join());
    await geometry(p);
    await p.keyboard.press("Escape");await p.click("#transcripts");await geometry(p);await p.click("#notes");
    await p.click("#new");await geometry(p);await p.click("#cancel");
  }
  assert.equal(matrix.size,12);
  await colors("Midnight","Blue");await p.click("#reset");await shot("normal");
  await p.click("#transcripts");await shot("transcripts");await p.click("#notes");
  await colors("Graphite","Lavender");await p.selectOption("#scenario","8");await shot("boundary");
  await colors("Plum","Amber");await p.selectOption("#scenario","9");await shot("failure");
  await colors("Midnight","Pink");await p.selectOption("#scenario","2");await shot("empty");
  await p.click("#new");await p.click("[data-id=T004]");await shot("composer");
  await colors("Midnight","Blue");await p.selectOption("#scenario","0");
  await p.focus("#order");await p.keyboard.press("Tab");await p.keyboard.press("Tab");
  await shot("focus");
  console.log(v,size,matrix.size,"appearance pairs passed");
}
