export type Part = {
  tag:
    | "p"
    | "h1"
    | "h2"
    | "h3"
    | "h4"
    | "h5"
    | "h6"
    | "blockquote"
    | "ol"
    | "ul"
    | "li"
    | "head"
    | "table"
    | "tr"
    | "td"
    | "link"
    | "alt"
    | "em"
    | "strong"
    | "s"
    | "pre"
    | "text"
    | "br"
    | "hr"
    | "code"
    | "task"
    | "math"
    | "display"
    | "literal"
    | "span";
  start: number;
  end: number;
  value?: string;
  children?: Part[];
};
type Run = { block: number; node: number; from: number; to: number; start: number; end: number };
export type Projection = { blocks: Part[]; readable: string; runs: Run[] };

// Build once per answer. Index only byte boundaries. Surrogate pairs stay intact.
export function offsets(text: string) {
  const index = new Uint32Array(new TextEncoder().encode(text).length + 1);
  let byte = 0,
    unit = 0;
  for (const ch of text) {
    const n = ch.codePointAt(0)!;
    byte += n < 128 ? 1 : n < 2048 ? 2 : n < 65536 ? 3 : 4;
    index[byte] = unit += ch.length;
  }
  return index;
}

// A search consumer passes UTF-16 offsets into readable. Nonliteral replacements
// resolve to their whole source token, and a formula is revealed as one element.
export function locate(doc: Projection, bytes: Uint32Array, from: number, to: number) {
  const output = offsets(doc.readable);
  return doc.runs.flatMap((run) => {
    const left = output[run.from],
      right = output[run.to];
    if (right <= from || left >= to) return [];
    const start = bytes[run.start],
      end = bytes[run.end];
    const literal = end - start === right - left;
    return [
      {
        block: run.block,
        node: run.node,
        start: literal ? start + Math.max(0, from - left) : start,
        end: literal ? end - Math.max(0, right - to) : end,
      },
    ];
  });
}

export function link(value: string) {
  if (
    !/^https?:\/\/[^/?#]/i.test(value) ||
    /[\s\\\x00-\x1f\x7f]/.test(value) ||
    value.split("://")[1]?.split(/[/?#]/)[0].includes("@") ||
    /%(?![\da-f]{2})/i.test(value)
  )
    return null;
  try {
    const url = new URL(value);
    return url.hostname && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function label(n: Part): string {
  return n.children?.map(label).join("") ?? n.value ?? "";
}

const escape = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const tags = new Set([
  "p",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "blockquote",
  "ol",
  "ul",
  "li",
  "table",
  "tr",
  "td",
  "em",
  "strong",
  "s",
  "pre",
  "code",
  "br",
  "hr",
]);

export function portable(body: string, doc: Projection | null, bytes: Uint32Array) {
  if (!doc) return { text: body, html: "<pre>" + escape(body) + "</pre>" };
  function serialize(n: Part, rich: boolean, depth = 0): string {
    const tag = n.tag;
    const value = n.value ?? "";
    if (tag === "display" || tag === "math" || tag === "literal") {
      const raw = body.slice(bytes[n.start], bytes[n.end]);
      return rich ? "<code>" + escape(raw) + "</code>" : raw;
    }
    if (tag === "task") return value + " ";
    if (tag === "text") return rich ? escape(value) : value;
    if (tag === "br") return rich ? "<br>" : "\n";
    if (tag === "hr") return rich ? "<hr>" : "";
    const list = tag === "ol" || tag === "ul";
    const cells = tag === "tr" || tag === "head";
    const children = n.children?.map((child, i) => {
      const content = serialize(child, rich, depth + Number(list));
      if (
        !rich &&
        (tag === "li" || tag === "blockquote") &&
        i &&
        ["ul", "ol", "p", "pre", "blockquote"].includes(child.tag)
      )
        return "\n" + content;
      if (rich || !list) return content;
      const prefix = tag === "ol" ? Number(value) + i + ". " : child.children?.[0]?.tag === "task" ? "" : "• ";
      return "  ".repeat(depth) + prefix + content;
    });
    const text =
      children?.join(rich ? "" : cells ? "\t" : list || tag === "table" ? "\n" : "") ??
      (rich ? escape(value) : value);
    if (!rich) return text;
    if (tag === "head") return "<tr>" + text.replaceAll("<td>", "<th>").replaceAll("</td>", "</th>") + "</tr>";
    if (!tags.has(tag)) return text;
    return "<" + tag + (tag === "ol" ? ' start="' + Number(value) + '"' : "") + ">" + text + "</" + tag + ">";
  }
  const lines = doc.blocks.map((block) => serialize(block, false)).join("\n\n");
  return {
    text: lines === body.trimEnd() ? body : lines,
    html: doc.blocks.map((block) => serialize(block, true)).join(""),
  };
}
