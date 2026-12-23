import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { notes, seed } from "./fixtures.js";

const origin = "http://127.0.0.1:17007/";
const screenshots = "screenshots";
await mkdir(screenshots,{recursive:true});
const browser = await chromium.launch();
const errors = [], matrix = [];
const themes = ["Midnight","Graphite","Plum"];
const accents = ["Blue","Lavender","Pink","Amber"];

function contrast(fg,bg) {
  function luminance(color) {
    const [r,g,b] = color.match(/../g).map(hex=>{
      const c = parseInt(hex,16)/255;
      return c<=0.04045 ? c/12.92 : ((c+.055)/1.055)**2.4;
    });
    return .2126*r + .7152*g + .0722*b;
  }
  const a = luminance(fg), b = luminance(bg);
  return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
}

async function check(layout,width) {
  const height = width === 800 ? 550 : 800;
  const page = await browser.newPage({viewport:{width,height}, serviceWorkers:"block"});
  page.setDefaultTimeout(4500);
  page.on("pageerror",error=>errors.push(String(error)));
  page.on("popup",()=>errors.push("Unexpected popup"));
  page.on("console",msg=>{if(msg.type()==="error") errors.push(msg.text());});
  await page.route("**/*",route=>{
    if ([origin,...["reader.css","app.js","worker.js"].map(p=>origin+p)].includes(route.request().url()))
      return route.continue();
    errors.push(route.request().url());
    return route.abort();
  });
  const click = selector => page.locator(selector).first().click();
  const select = (id,value)=>page.selectOption("#"+id,String(value));
  const idle = ()=>page.waitForSelector("[data-state=pending]",{state:"detached"});
  const shot = label=>page.screenshot({path:`${screenshots}/${layout}-${width}x${height}-${label}.png`});
  const focus = async selector=>assert(await page.locator(selector).first().evaluate(node=>node===document.activeElement && getComputedStyle(node).outlineStyle==="solid"),"Missing focus on "+selector);
  const simulate = value=>select("simulate",value);
  const choose = async index=>{
    await click("#reset");
    await click('button[data-layout="'+layout+'"]');
    await select("fixture",index);
  };
  async function copy(format) {
    await click("#copy");
    await click("#formats button:nth-child("+format+")");
    return page.evaluate(()=>window.mock.clipboard);
  }
  const openOutline = async ()=>{
    if (await page.locator("nav").isHidden()) await click("#outline");
  };

  await page.goto(origin);
  for (let i=0;i<notes.length;i++) {
    await choose(i);
    const {title,body} = notes[i];
    console.log(layout,width,title);
    await idle();
    const counts = await page.evaluate(()=>["math","pre svg","[data-state=source]"].map(s=>document.querySelectorAll(s).length));
    assert.deepEqual(counts,[[3,0,0],[7,0,0],[0,2,1],[0,0,0],[0,4,0],[1,0,0],[1,0,2],[0,0,0],[0,0,1],[1,0,1]][i]);
    if (i===0) {
      assert.equal(await page.locator("pre:has([class^=hljs])").count(),6);
      await shot("normal");
    }
    if (i===1) assert.match(await page.innerText("article"),/\$5 and \$10 stays literal, as does \$x\$/);
    if (i===7) {
      await click("#details");
      assert.match(await page.innerText("dialog"),/Source unavailable/);
      await page.keyboard.press("Escape");
      assert(await page.locator("#outline").isDisabled());
    }
    if (i===8) {
      assert.equal(await page.locator("article :is(img,script,a,iframe,button.link)").count(),0);
      await page.getByText("Run code",{exact:false}).first().click();
      assert(await page.evaluate(()=>!window.unsafe && !window.mock.launches.length));
    }
    if (i===3) {
      const links = page.locator("button.link");
      for (let j=0;j<2;j++) {
        await links.nth(j).focus();
        assert.equal(await page.evaluate(()=>window.mock.launches.length),j);
        if (j===0) await page.keyboard.press("Enter");
        else await links.nth(j).click();
      }
      assert.deepEqual(await page.evaluate(()=>window.mock.launches),["https://example.org/study","http://example.org/log"]);
      await simulate("Launch error");
      await links.first().click();
      assert.match(await page.innerText("#status"),/Could not/);
      assert.equal(await page.evaluate(()=>window.mock.launches.length),2);
      await simulate("Normal");
    }
    const sourceCopy = await copy(1), plain = await copy(2), rich = await copy(3);
    assert.equal(sourceCopy.text,body);
    assert.equal(plain.text,rich.text);
    assert(plain.text && rich.html);
    assert.doesNotMatch(rich.html,/<(?:button|script|img|a |svg|math|iframe)|Copy code|Offline simulation/i);
    assert.doesNotMatch(plain.text,/Copy code|Offline simulation/);
    if (i===7) assert.equal(plain.text,body);
    if (i===3) {
      for (const tag of ["strong","em","ul","ol","table","s"]) assert(rich.html.includes("<"+tag+">"));
      assert(plain.text.includes("☑ Freeze") && plain.text.includes("Lead\tWindow"));
    }
    if (i===0) assert(rich.html.includes("<pre><code>") && plain.text.includes("loss.backward()"));
    if (i===2) assert(plain.text.includes("flowchart LR") && rich.html.includes("sequenceDiagram"));
    if (i===1) assert(plain.text.includes("\\frac") && rich.html.includes("\\frac"));
    const code = [...body.matchAll(/^\x60{3}[^\n]*\n([\s\S]*?)(?:^\x60{3}|$(?![\s\S]))/gm)];
    assert.equal(await page.locator(".caption button").count(),code.length);
    for (const [j,match] of code.entries()) {
      await page.locator(".caption button").nth(j).click();
      assert.equal(await page.evaluate(()=>window.mock.clipboard.text),match[1]);
    }
    await click("#top");
    await page.evaluate(()=>document.querySelector("#status").hidden=true);
    for (const theme of themes) for (const accent of accents) {
      await select("theme",theme);
      await select("accent",accent);
      const test = await page.evaluate(()=>{
        const main = document.querySelector("main");
        const sheet = getComputedStyle(document.body);
        const tokens = ["ink","dim","accent","bg","rail","line","panel","selected"].map(name=>sheet.getPropertyValue("--"+name).trim().slice(1));
        function bounds() {
          return [document.documentElement,main,document.querySelector("article")].every(el=>el.scrollWidth<=el.clientWidth+1)
            && document.querySelector("#copy").getBoundingClientRect().right<=innerWidth
            && document.querySelector("#reset").getBoundingClientRect().right<=innerWidth;
        }
        const start = bounds() && main.scrollTop === 0;
        main.scrollTop = main.scrollHeight;
        const end = bounds() && main.scrollTop + main.clientHeight >= main.scrollHeight-1;
        main.scrollTop = 0;
        return {start,end,tokens};
      });
      assert(test.start && test.end,JSON.stringify({layout,width,i,theme,accent,test}));
      const [ink,dim,color,bg,rail,line,panel,selected] = test.tokens;
      const ratios = [ink,dim,color,"f4afce","99bcff","9ee3c9","ffca91"].flatMap(fg=>[bg,rail,panel].map(surface=>contrast(fg,surface)));
      ratios.push(contrast(color,selected),contrast(color,"101726"),contrast(ink,line));
      assert(Math.min(...ratios)>=4.5);
      matrix.push([layout,width,height,i+1,theme,accent,Math.min(...ratios).toFixed(2)]);
    }
    if (i===9) {
      await select("theme","Graphite");
      await select("accent","Lavender");
      const regions = page.locator(".wide");
      assert.equal(await regions.count(),4);
      for (const region of await regions.all()) {
        await region.focus();
        const width = await region.evaluate(n=>n.scrollWidth-n.clientWidth);
        assert(width>0,"Expected local overflow "+await region.getAttribute("aria-label"));
        await page.keyboard.press("ArrowRight");
        await page.waitForFunction(()=>document.activeElement.scrollLeft>0);
        await region.evaluate(n=>n.scrollLeft=n.scrollWidth);
        assert.equal(await region.evaluate(n=>n.scrollLeft),width);
        assert(await page.evaluate(()=>!document.querySelector("main").scrollLeft && !window.scrollX));
        if (await region.getAttribute("aria-label")==="Table") await shot("boundary");
      }
    }
    if (i!==7) {
      await openOutline();
      const last = page.locator("nav button").last();
      await last.focus();
      await page.keyboard.press("Enter");
      assert(await page.evaluate(()=>document.activeElement.parentElement===document.querySelector("article")));
    }
    await click("#top");
    await click("#markdown");
    assert.equal(await page.textContent("article"),body);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth && document.querySelector("main").scrollWidth===document.querySelector("main").clientWidth));
    assert.equal((await copy(1)).text,body);
    await click("#status button");
    assert.equal(await page.textContent("dialog pre"),body);
    await page.keyboard.press("Escape");
    await click("#preview");
    await idle();
    await page.focus("#copy");
    await page.keyboard.press("Enter");
    await focus("#formats button");
    await page.keyboard.press("Escape");
    await focus("#copy");
    assert.equal(page.url(),origin);
    assert.deepEqual(errors,[]);
  }
  await choose(4);
  await simulate("Slow diagrams");
  await shot("pending");
  assert(await page.locator("pre [data-state=pending]").count());
  await openOutline();
  await shot("outline");
  if (layout!=="B") {
    await page.keyboard.press("Escape");
    await focus("#outline");
    await openOutline();
  }
  const second = page.getByRole("button",{name:"Worked examples (2)",exact:true});
  await second.focus();
  await page.keyboard.press("Enter");
  const heading = page.locator("h3").nth(1);
  const offset = ()=>heading.evaluate(el=>el.getBoundingClientRect().top);
  const mark = await offset();
  assert(mark>80 && mark<200);
  await select("fixture",5);
  await select("fixture",4);
  assert(Math.abs(mark-await offset())<2);
  await idleSlow(page);
  assert(Math.abs(mark-await offset())<2);
  await click("#top");
  assert.equal(await page.locator("main").evaluate(el=>el.scrollTop),0);

  await choose(0);
  await select("theme","Plum");
  await select("accent","Amber");
  await simulate("Copy denied");
  for (const index of [1,2,3,4]) {
    if (index===4) await click(".caption button");
    else await copy(index);
    assert(await page.locator("dialog [role=alert]").isVisible());
    assert(await page.evaluate(()=>getSelection().toString().length>0));
    if (index===3) await shot("failure");
    await page.keyboard.press("Escape");
    await focus(index===4?".caption button":"#copy");
  }
  await simulate("Parse error");
  assert.equal(await page.textContent("article pre"),notes[0].body);
  await click("#markdown");
  assert.equal(await page.textContent("article"),notes[0].body);
  await click("#preview");
  assert.equal((await copy(1)).text,notes[0].body);
  await simulate("Worker error");
  await idle();
  assert.equal(await page.locator("[data-state=source]").count(),9);
  await click("#reset");
  assert(await page.evaluate(()=>!window.mock.clipboard && !window.mock.launches.length && document.body.dataset.layout==="B"));
  await page.close();
}

async function idleSlow(page) {
  await page.waitForSelector("[data-state=pending]",{state:"detached",timeout:8000});
}
try {
  for (const layout of "ABC") for (const width of [1200,800]) await check(layout,width);
  assert.deepEqual(errors,[]);
  assert.equal(matrix.length,720);
  const rows = [["layout","width","height","fixture","theme","accent","minContrast"],...matrix];
  await writeFile("matrix.csv",rows.map(row=>row.join(",")).join("\n")+"\n");
  console.log("PASS",seed,browser.version(),matrix.length);
} finally { await browser.close(); }
