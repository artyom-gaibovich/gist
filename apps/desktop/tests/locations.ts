import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { link, locate, offsets, type Projection } from "../src/document";
import cases from "./urls.json";

for (const [address, valid] of cases) assert.equal(!!link(String(address)), valid, String(address));
const docs: Projection[] = JSON.parse(readFileSync(process.argv[2], "utf8"));
const bodies: string[] = JSON.parse(readFileSync(process.argv[3], "utf8"));
const tests: [number, string, number][] = [
  [5, "Изучаем машинное обучение на примерах.", 0],
  [5, "Термин", 0],
  [5, "Градиент", 0],
  [5, "🌍", 0],
  [5, "e\u0301", 0],
  [5, "E=mc^2", 0],
  [4, "Worked examples", 1],
  [4, "loss.backward()", 3],
];
for (const [i, needle, occurrence] of tests) {
  const doc = docs[i],
    body = bodies[i];
  const matches = [...doc.readable.matchAll(new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gu"))];
  const start = matches[occurrence].index!;
  const targets = locate(doc, offsets(body), start, start + needle.length);
  assert(targets.length);
  assert.equal(targets.map((t) => body.slice(t.start, t.end)).join(""), needle);
  assert.equal(
    targets[0].start,
    needle.includes("машинное")
      ? body.indexOf("Изучаем")
      : body
          .split(needle)
          .slice(0, occurrence + 1)
          .join(needle).length,
  );
  assert(targets.every((t) => doc.blocks.some((b) => b.start === t.block)));
}
console.log("Readable text locations and URL fixtures passed");
