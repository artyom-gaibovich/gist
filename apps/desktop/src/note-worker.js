import katex from "katex";
import { parseDocument } from "htmlparser2";
import hljs from "highlight.js/lib/core";
import python from "highlight.js/lib/languages/python";
import go from "highlight.js/lib/languages/go";
import rust from "highlight.js/lib/languages/rust";
import sql from "highlight.js/lib/languages/sql";
import json from "highlight.js/lib/languages/json";
import shell from "highlight.js/lib/languages/bash";

for (const [name, grammar] of Object.entries({ python, go, rust, sql, json, shell }))
  hljs.registerLanguage(name, grammar);

// Only renderer-generated math and highlight spans can enter the result.
const tags = new Set(
  "span math semantics mrow mi mo mn mtext mspace mfrac msub msup msubsup mtable mtr mtd mstyle mover munder munderover msqrt mroot mpadded".split(
    " ",
  ),
);
function project(markup) {
  let left = 12000;
  function visit(node) {
    if (--left < 0) throw Error();
    if (node.type === "text") return node.data;
    const { name, attribs, children } = node;
    if (name === "annotation") return "";
    if (!tags.has(name)) throw Error();
    const attrs = {};
    for (const key of [
      "display",
      "stretchy",
      "mathvariant",
      "columnalign",
      "displaystyle",
      "width",
      "accent",
      "fence",
    ])
      if (attribs[key]) attrs[key] = attribs[key];
    if (name === "span" && /^hljs-[\w-]+/.test(attribs.class)) attrs.class = attribs.class.split(" ")[0];
    return { name, attrs, children: children.map(visit) };
  }
  return visit(parseDocument(markup, { xmlMode: true }).children[0]);
}

// Only plain text and explicit line breaks are allowed in flowchart labels.
function flowchart(lines, vertical) {
  const nodes = [];
  const ids = new Map();
  const edges = [];
  function node(id, label) {
    if (!ids.has(id)) {
      if (nodes.length === 100) throw Error();
      ids.set(id, nodes.length);
      nodes.push({ rank: 0 });
    }
    const index = ids.get(id);
    if (label !== undefined) {
      const rows = label.split(/<br\s*\/?>/i).map((row) => row.trim());
      if (rows.length > 4 || rows.some((row) => !row || row.length > 64 || /[<>]/.test(row))) throw Error();
      nodes[index].rows = rows;
    }
    return index;
  }

  const endpoint = String.raw`(\w{1,15})(?:\["([^"]{1,280})"\])?`;
  const arrow = new RegExp("^" + endpoint + "\\s*-->\\s*" + endpoint + "$");
  for (const line of lines) {
    const match = line.match(arrow);
    if (!match) throw Error();
    const [, from, fromLabel, to, toLabel] = match;
    edges.push({ a: node(from, fromLabel), b: node(to, toLabel) });
  }
  for (const [id, index] of ids) nodes[index].rows ??= [id];

  // Each node follows its longest incoming path, regardless of declaration order.
  for (let pass = 0; pass < nodes.length; pass++) {
    let changed = false;
    for (const { a, b } of edges) {
      if (nodes[b].rank > nodes[a].rank) continue;
      nodes[b].rank = nodes[a].rank + 1;
      changed = true;
    }
    if (!changed) return { vertical, nodes, edges };
  }
  throw Error(); // A cycle has no finite ranking.
}

function diagram(source) {
  const [kind, ...lines] = source
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length || lines.length > 200) throw Error();
  if (/^flowchart (LR|TD|TB)$/.test(kind)) return flowchart(lines, kind !== "flowchart LR");
  if (kind !== "sequenceDiagram") throw Error();

  const names = new Set();
  const edges = lines.map((line) => {
    const match = line.match(/^(\w{1,15})(--?>>)(\w{1,15}): ([\w ]{1,36})$/);
    if (!match) throw Error();
    const [, from, arrow, to, label] = match;
    names.add(from).add(to);
    const ids = [...names];
    const a = ids.indexOf(from);
    const b = ids.indexOf(to);
    if (a === b || names.size > 100) throw Error();
    return { a, b, label, dashed: arrow === "-->>" };
  });
  return { names: [...names], edges };
}

self.onmessage = ({ data: { language, source, display } }) => {
  try {
    if (language === "mermaid") return postMessage(diagram(source));
    if (language === "math") {
      const result = katex.renderToString(source, {
        output: "mathml",
        trust: () => { throw Error("Unsupported command"); },
        strict: "error",
        throwOnError: true,
        displayMode: display,
        maxExpand: 500,
        maxSize: 10,
      });
      return postMessage(project(result));
    }
    const result = hljs.highlight(source, { language });
    postMessage(project("<span>" + result.value + "</span>"));
  } catch {
    postMessage(null);
  }
};
