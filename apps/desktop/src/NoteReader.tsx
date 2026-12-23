import { createElement, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Note } from "./Notes";
import { label, link, offsets, portable, type Part } from "./document";
import { render, type Job } from "./illustrations";
import "./NoteReader.css";

type Mark = { start: number; top: number };
const positions = new Map<string, Mark>();
const grammars = new Set(["python", "go", "rust", "sql", "json", "shell", "bash", "sh", "mermaid"]);
const safe = new Set([
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "p",
  "em",
  "strong",
  "s",
  "blockquote",
  "ul",
  "ol",
  "li",
  "tr",
  "td",
]);
const region = (name: string) => ({ tabIndex: 0, role: "region", "aria-label": name, className: "wide" });

function mark(root: HTMLElement): Mark {
  const edge = root.getBoundingClientRect().top;
  const nodes = root.children;
  let left = 0,
    right = nodes.length;
  while (left < right) {
    const mid = (left + right) >>> 1;
    if (nodes[mid].getBoundingClientRect().bottom <= edge) left = mid + 1;
    else right = mid;
  }
  const node = nodes[left] as HTMLElement | undefined;
  return { start: Number(node?.dataset.block ?? 0), top: (node?.getBoundingClientRect().top ?? edge) - edge };
}
function restore(root: HTMLElement, pos?: Mark) {
  const node = pos && root.querySelector<HTMLElement>('[data-block="' + pos.start + '"]');
  if (node) root.scrollTop += node.getBoundingClientRect().top - root.getBoundingClientRect().top - pos.top;
  else root.scrollTop = 0;
}

type Manual = { name: string; text: string; html?: string };
function Recovery({ data, close }: { data: Manual; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const selection = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = dialog.current!;
    box.showModal();
    window.getSelection()?.selectAllChildren(selection.current!);
    return () => box.close();
  }, []);
  return (
    <dialog ref={dialog} onCancel={close} className="copy-dialog">
      <p role="alert">Could not copy {data.name}. Select the content and press ⌘C.</p>
      <div ref={selection} className="manual">
        {data.html ? <div dangerouslySetInnerHTML={{ __html: data.html }} /> : <pre>{data.text}</pre>}
      </div>
      {data.html && (
        <details>
          <summary>Plain alternative (formatting will be lost)</summary>
          <pre>{data.text}</pre>
        </details>
      )}
      <button onClick={close}>Close</button>
    </dialog>
  );
}

export function NoteReader({ note }: { note: Note }) {
  const { body, document: doc } = note;
  const id = "note:" + note.id;
  const bytes = useMemo(() => (doc ? offsets(body) : new Uint32Array()), [body, doc]);
  const blocks = useMemo(() => {
    if (doc?.blocks.length) return doc.blocks;
    const chunks: Part[] = [];
    for (let start = 0; start < body.length; ) {
      let end = Math.min(start + 16384, body.length);
      if (end < body.length && /[\uD800-\uDBFF]/.test(body[end - 1])) end--;
      chunks.push({ tag: "literal", start, end, value: body.slice(start, end) });
      start = end;
    }
    return chunks;
  }, [body, doc]);
  const outline = useMemo(() => {
    const seen = new Map<string, number>();
    return blocks.flatMap((n) => {
      if (!/^h[1-6]$/.test(n.tag)) return [];
      const name = label(n),
        occurrence = (seen.get(name) ?? 0) + 1;
      seen.set(name, occurrence);
      return [{ start: n.start, depth: +n.tag[1], name: name + (occurrence > 1 ? " (" + occurrence + ")" : "") }];
    });
  }, [blocks]);
  const [source, setSource] = useState(false);
  const [menu, setMenu] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 2500);
    return () => clearTimeout(timer);
  }, [message]);
  const [manual, setManual] = useState<Manual>();
  const root = useRef<HTMLDivElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const switching = useRef<Mark | null>(null);
  const origin = useRef<HTMLElement | null>(null);
  const raw = (n: Part) => body.slice(bytes[n.start], bytes[n.end]);

  useLayoutEffect(() => {
    const area = root.current!;
    restore(area, switching.current ?? positions.get(id));
    switching.current = null;
    const jobs: Job[] = [];
    area.querySelectorAll<HTMLElement>("[data-language]").forEach((target) => {
      jobs.push({
        target,
        language: target.dataset.language!,
        literal: target.dataset.literal!,
        source: target.dataset.source!,
        display: target.classList.contains("equation"),
      });
    });
    const cancel = render(jobs, (update) => {
      const pos = mark(area);
      update();
      restore(area, pos);
    });
    return () => {
      positions.set(id, mark(area));
      cancel();
    };
  }, [id, source, blocks]);
  useLayoutEffect(() => {
    if (!menu) return;
    const popup = controls.current!.querySelector<HTMLElement>(".reader-popup")!;
    popup.querySelector("button")?.focus();
    function outside(e: PointerEvent) {
      if (!popup.contains(e.target as Node) && e.target !== trigger.current) setMenu("");
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [menu]);
  function changeMode(next: boolean) {
    if (source === next) return;
    switching.current = mark(root.current!);
    setMenu("");
    setSource(next);
  }
  function dismiss() {
    setMenu("");
    trigger.current?.focus();
  }
  async function copy(format: string, code?: string) {
    if (menu) dismiss();
    const focus = document.activeElement as HTMLElement;
    const value =
      code !== undefined ? { text: code } : format === "Markdown" ? { text: body } : portable(body, doc, bytes);
    const html = format === "formatted text" && "html" in value ? (value.html as string) : undefined;
    setMessage("");
    try {
      if (html)
        await navigator.clipboard.write([
          new ClipboardItem({
            // WebKit exposes types in fidelity order. Prefer HTML in rich editors.
            "text/html": new Blob([html], { type: "text/html" }),
            "text/plain": new Blob([value.text], { type: "text/plain" }),
          }),
        ]);
      else await navigator.clipboard.writeText(value.text);
      setMessage("Copied " + format);
    } catch {
      origin.current = focus;
      setManual({ name: format, text: value.text, html });
    }
  }
  function part(n: Part, index: number, head = false): React.ReactNode {
    const { tag, value = "", children = [] } = n;
    const key = n.start + "-" + tag + "-" + index;
    const content = () => children.map((c, i) => part(c, i, tag === "head"));
    const props = { "data-byte": n.start };
    switch (tag) {
      case "text":
        return (
          <span {...props} key={key}>
            {value}
          </span>
        );
      case "task":
        return (
          <span className="task" key={key}>
            {value}
          </span>
        );
      case "br":
        return <br key={key} />;
      case "hr":
        return <hr key={key} />;
      case "literal":
        return (
          <div key={key} className="literal">
            {value}
          </div>
        );
      case "code":
        return (
          <code key={key} data-byte={n.start}>
            {value}
          </code>
        );
      case "link": {
        const url = link(value);
        return url ? (
          <button
            className="reader-link"
            title={url}
            key={key}
            onClick={() =>
              invoke("open_note_link", { url }).catch(() => setMessage("Could not open the browser."))
            }
          >
            {content()}
          </button>
        ) : (
          <span key={key}>{content()}</span>
        );
      }
      case "table":
        return (
          <div {...region("Table")} key={key}>
            <table>
              <tbody>{content()}</tbody>
            </table>
          </div>
        );
      case "head":
        return <tr key={key}>{content()}</tr>;
      case "pre": {
        const code = label(n);
        const language = value.toLowerCase();
        return (
          <div key={key} className="listing">
            <div className="caption">
              <span className="language">{value || "Text"}</span>
              <button
                onClick={(e) => {
                  e.currentTarget.focus();
                  copy("code", code);
                }}
              >
                Copy code
              </button>
            </div>
            <pre {...region("Code")}>
              <code
                data-byte={children[0]?.start}
                data-language={grammars.has(language) ? language : undefined}
                data-source={code}
                data-literal={code}
              >
                {code}
              </code>
            </pre>
          </div>
        );
      }
      case "math":
      case "display": {
        const literal = raw(n);
        return (
          <span
            {...(tag === "display" ? region("Equation") : {})}
            className={tag === "display" ? "wide equation" : "inline-formula"}
            key={key}
            data-byte={n.start}
            data-language="math"
            data-source={value}
            data-literal={literal}
          >
            {literal}
          </span>
        );
      }
      default:
        return createElement(
          head ? "th" : safe.has(tag) ? tag : "span",
          { ...props, key, start: tag === "ol" ? Number(value) : undefined },
          content(),
        );
    }
  }
  function toggle(name: string, title: string) {
    return (
      <button
        aria-expanded={menu === name}
        disabled={name === "outline" && !outline.length}
        onClick={(event) => {
          trigger.current = event.currentTarget;
          setMenu(menu === name ? "" : name);
        }}
      >
        {title}
      </button>
    );
  }
  return (
    <div className="note-reader">
      <div
        ref={controls}
        className="reader-controls"
        onKeyDown={(e) => {
          if (e.key === "Escape" && menu) dismiss();
          if (menu && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
            e.preventDefault();
            const active = document.activeElement;
            const next = e.key === "ArrowUp" ? active?.previousElementSibling : active?.nextElementSibling;
            if (next instanceof HTMLButtonElement) next.focus();
          }
        }}
        onMouseDown={(e) => {
          // WebKit can blur the focused menu item before dispatching its click.
          if ((e.target as HTMLElement).closest(".reader-popup button")) e.preventDefault();
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setMenu("");
        }}
      >
        {toggle("outline", "☰ Outline")}
        <div className="modes">
          <button aria-pressed={!source} onClick={() => changeMode(false)}>
            Preview
          </button>
          <button aria-pressed={source} onClick={() => changeMode(true)}>
            Markdown
          </button>
        </div>
        <button
          onClick={() => {
            root.current!.scrollTop = 0;
            root.current!.focus();
          }}
        >
          ↑ Top
        </button>
        {toggle("copy", "Copy ⌄")}
        {menu === "outline" && (
          <nav className="reader-popup" aria-label="Note outline">
            {outline.map((o) => (
              <button
                key={o.start}
                style={{ paddingLeft: 8 + o.depth * 8 }}
                onClick={() => {
                  setMenu("");
                  const area = root.current!;
                  const dest = area.querySelector<HTMLElement>('[data-block="' + o.start + '"]')!;
                  dest.focus({ preventScroll: true });
                  restore(area, { start: o.start, top: 12 });
                }}
              >
                {o.name}
              </button>
            ))}
          </nav>
        )}
        {menu === "copy" && (
          <div className="reader-popup formats">
            {["Markdown", "plain text", "formatted text"].map((name) => (
              <button key={name} onClick={() => copy(name)}>
                Copy as {name}
              </button>
            ))}
          </div>
        )}
      </div>
      <p role="status">{message}</p>
      {!doc && !source && <p role="alert">Preview unavailable. Showing original Markdown.</p>}
      <div
        className={source ? "note-content markdown" : "note-content preview"}
        ref={root}
        tabIndex={0}
        aria-label="Note body"
      >
        {blocks.map((n, i) => (
          <div key={Number(source) + "-" + n.start + "-" + i} tabIndex={-1} data-block={n.start}>
            {source
              ? doc?.blocks.length
                ? body.slice(i ? bytes[n.start] : 0, bytes[blocks[i + 1]?.start])
                : n.value
              : part(n, i)}
          </div>
        ))}
      </div>
      {manual && (
        <Recovery
          data={manual}
          close={() => {
            setManual(undefined);
            origin.current?.focus();
          }}
        />
      )}
    </div>
  );
}
