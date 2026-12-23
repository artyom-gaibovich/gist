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

// A deliberately small Mermaid grammar. No directives or arbitrary SVG.
function diagram(source) {
  const [kind, ...lines] = source
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim());
  const flow = kind === "flowchart LR";
  if ((!flow && kind !== "sequenceDiagram") || !lines.length || lines.length > 200) throw Error();
  const names = new Set();
  const edges = lines.map((line) => {
    const match = line.match(
      flow ? /^(\w{1,15}) --> (\w{1,15})$/ : /^(\w{1,15})(--?>>)(\w{1,15}): ([\w ]{1,36})$/,
    );
    if (!match) throw Error();
    const [, from, to, label, dashed] = flow ? match : [null, match[1], match[3], match[4], match[2] === "-->>"];
    names.add(from).add(to);
    const ids = [...names];
    const a = ids.indexOf(from),
      b = ids.indexOf(to);
    if (a === b || (flow && b !== a + 1) || names.size > 100) throw Error();
    return { a, b, label, dashed };
  });
  return { flow, names: [...names], edges };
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
