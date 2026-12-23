import {chromium} from "playwright";
import assert from "node:assert/strict";
import {mkdir, writeFile} from "node:fs/promises";
import {setTimeout as wait} from "node:timers/promises";

const browser = await chromium.launch();
const url = "http://127.0.0.1:17007/";
const output = "lecture";
await mkdir(output,{recursive:true});
const errors = [];
const sessions = [];
for (const layout of "ABC") for (const width of [1200,800]) {
  const page = await browser.newPage({viewport:{width,height:width===800?550:800}});
  page.on("pageerror",e=>errors.push(e.message));
  page.on("request",r=>{if (!r.url().startsWith(url)) errors.push(r.url());});
  await page.goto(url);
  await page.click("button[data-layout="+layout+"]");
  await page.selectOption("#fixture","4");
  await page.waitForSelector("article [data-state=pending]",{state:"detached"});
  assert.equal(await page.locator("pre svg").count(),4);
  const name = layout + width;
  sessions.push({page,name});
}
const start = Date.now(), records = [];
try {
  for (let step=0; step<=120; step++) {
    await wait(Math.max(0,start + step*10000 - Date.now()));
    await Promise.all(sessions.map(async ({page,name})=>{
      const record = await page.evaluate(fraction=>{
        const main = document.querySelector("main");
        main.scrollTop = (main.scrollHeight-main.clientHeight)*fraction;
        const {top,bottom} = main.getBoundingClientRect();
        const visible = [...document.querySelector("article").children].filter(el=>{
          const rect = el.getBoundingClientRect();
          return rect.top < bottom && rect.bottom > top;
        });
        return {offset:main.scrollTop,first:visible[0]?.innerText.slice(0,40),
          last:visible.at(-1)?.innerText.slice(-40),gap:main.scrollHeight-main.clientHeight-main.scrollTop,
          overflow:main.scrollWidth-main.clientWidth,controls:document.querySelector("#copy").getBoundingClientRect().bottom<=top};
      },step/120);
      assert(record.first && record.controls && !record.overflow);
      if (step === 120) assert(record.gap <= 1 && record.last.includes("final model"));
      records.push({step,name,...record});
      if (!(step%30)) await page.screenshot({path:output+"/"+name+"-"+step+".png"});
    }));
    if (!(step%6)) {
      console.log(new Date().toISOString(),step,records.length,errors);
      await writeFile(output+"/readings.json",JSON.stringify({start,elapsed:Date.now()-start,records,errors}));
    }
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
