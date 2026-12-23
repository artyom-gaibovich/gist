import { invoke } from "@tauri-apps/api/core";
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";

export type Scope =
  | { kind: "transcripts" | "notes"; courses: string[]; order: "newest" | "oldest" }
  | { kind: "jobs"; active: boolean }
  | { kind: "linkedNotes"; recordId: string };

export type PageResult<T> = {
  rows: T[];
  collectionTotal: number;
  matchingTotal: number;
  size: number;
  page: number | null;
  pageCount: number;
  range: { start: number; end: number } | null;
};

export type Revision = { version: number; current: () => number };
type Bookmark = { signature: string; page: number; scroll: number; focus?: string };
export type CollectionSession = Map<string, Bookmark>;

const sizes = { transcripts: 25, notes: 10, jobs: 25, linkedNotes: 5 };
const allowedSizes = (kind: Scope["kind"]) => kind === "linkedNotes" ? [5, 10, 25] : [10, 25, 50, 100];
const preferenceKey = (kind: Scope["kind"]) => "collection-page-size-v1:" + kind;
const number = new Intl.NumberFormat("en");
const scopeKey = (scope: Scope) => scope.kind === "linkedNotes" ? "linkedNotes:" + scope.recordId : scope.kind;

function savedSize(kind: Scope["kind"]) {
  const saved = Number(localStorage.getItem(preferenceKey(kind)));
  return allowedSizes(kind).includes(saved) ? saved : sizes[kind];
}

function firstVisible(container: HTMLDivElement) {
  const edge = container.querySelector("thead")?.getBoundingClientRect().bottom ?? container.getBoundingClientRect().top;
  for (const [index, row] of [...container.querySelectorAll<HTMLElement>("[data-row-id]")].entries()) {
    const bounds = row.getBoundingClientRect();
    if (bounds.bottom > edge + 1) return { id: row.dataset.rowId!, index, offset: Math.min(0, bounds.top - edge) };
  }
}

type Props<T> = {
  label: string;
  empty: string;
  noMatches?: string;
  scope: Scope;
  revision: Revision;
  session: CollectionSession;
  controls?: ReactNode;
  render: (rows: T[]) => ReactNode;
};

export function Collection<T>({ label, empty, noMatches, scope, revision, session, controls, render }: Props<T>) {
  const key = scopeKey(scope);
  const signature = JSON.stringify(scope);
  const saved = session.get(key);
  const initial = saved?.signature === signature ? saved.page : 1;
  const [size, setSize] = useState(() => savedSize(scope.kind));
  const [target, setTarget] = useState<{ signature: string; page: number; anchor?: ReturnType<typeof firstVisible>; reset?: boolean }>(
    () => ({ signature, page: initial }),
  );
  const requested = target.signature === signature ? target : undefined;
  const [result, setResult] = useState<{ signature: string; page: PageResult<T> }>();
  const previous = result?.signature === signature ? result.page : undefined;
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [retry, setRetry] = useState(0);
  const request = useRef(0);
  const scroller = useRef<HTMLDivElement>(null);
  const mounted = useRef(false);
  const last = useRef<{ target: typeof target | undefined; signature: string; size: number; page: number }>(undefined);
  const restore = useRef<{ bookmark?: Bookmark; anchor?: ReturnType<typeof firstVisible>; focus?: boolean }>(undefined);

  useLayoutEffect(() => {
    if (revision.version < 0) return;
    if (target.signature !== signature) {
      request.current++;
      setTarget({ signature, page: 1, reset: true });
      return;
    }
    const ticket = ++request.current;
    const version = revision.current();
    const repeated = last.current && last.current.target === requested && last.current.signature === signature && last.current.size === size;
    const anchor = repeated ? undefined : requested?.anchor;
    const page = repeated ? last.current!.page : requested?.page ?? 1;
    const bookmark = session.get(key);
    const scroll = requested?.reset && !repeated ? 0 : bookmark?.signature === signature ? bookmark.scroll : 0;
    const focus = bookmark?.signature === signature && (!requested?.reset || repeated || anchor)
      ? bookmark.focus : undefined;
    setStatus("loading");
    const entity = scope.kind === "jobs" ? "job" : scope.kind === "transcripts" ? "transcript" : "note";
    invoke<PageResult<T>>("collection_page", {
      request: { scope: JSON.parse(signature), page, size, anchor: anchor && { kind: entity, id: anchor.id } },
    }).then(data => {
      if (ticket !== request.current || revision.current() !== version) return;
      const current = session.get(key);
      const latestScroll = current === bookmark ? current?.scroll : undefined;
      const accepted = { signature, page: data.page ?? 1,
        scroll: requested?.reset && !repeated ? 0 : latestScroll ?? scroll, focus };
      session.set(key, accepted);
      const shouldFocus = (!mounted.current && document.activeElement === document.body)
        || !!scroller.current?.contains(document.activeElement);
      const canAnchor = repeated || !requested?.reset || !!anchor;
      restore.current = {
        bookmark: accepted,
        anchor: anchor ?? (canAnchor && mounted.current && scroller.current ? firstVisible(scroller.current) : undefined),
        focus: shouldFocus && !!focus,
      };
      mounted.current = true;
      last.current = { target: requested, signature, size, page: data.page ?? 1 };
      setResult({ signature, page: data });
      setStatus("ready");
    }, () => {
      if (ticket === request.current && revision.current() === version) setStatus("error");
    });
    return () => { request.current++; };
  }, [key, requested, retry, revision.current, revision.version, scope.kind, session, signature, size, target.signature]);

  useLayoutEffect(() => {
    const element = scroller.current;
    const pending = restore.current;
    if (!element || !pending) return;
    restore.current = undefined;
    element.scrollTop = pending.bookmark?.scroll ?? 0;
    if (pending.anchor) {
      const row = element.querySelector<HTMLElement>('[data-row-id="' + CSS.escape(pending.anchor.id) + '"]');
      if (row) {
        const bounds = row.getBoundingClientRect();
        const edge = element.querySelector("thead")?.getBoundingClientRect().bottom ?? element.getBoundingClientRect().top;
        element.scrollTop += bounds.top - edge - Math.max(pending.anchor.offset, -bounds.height + 8);
      }
    }
    if (pending.focus && pending.bookmark?.focus) {
      const action = element.querySelector<HTMLElement>('[data-row-action="' + CSS.escape(pending.bookmark.focus) + '"]');
      (action ?? element.querySelector<HTMLElement>("[data-row-action]") ?? element).focus({ preventScroll: true });
    }
  }, [result]);

  function go(page: number) {
    if (page === previous?.page && status !== "loading") return;
    request.current++;
    setTarget({ signature, page, reset: true });
  }

  function resize(value: number) {
    const anchor = scroller.current && previous?.rows.length ? firstVisible(scroller.current) : undefined;
    const ordinal = (previous?.range?.start ?? 1) - 1 + (anchor?.index ?? 0);
    localStorage.setItem(preferenceKey(scope.kind), String(value));
    request.current++;
    setSize(value);
    setTarget({ signature, page: Math.floor(ordinal / value) + 1, anchor, reset: true });
  }

  return <div className="collection-pane" aria-label={label + " collection"}>
    {controls && <div className="collection-controls">{controls}</div>}
    {status === "loading" && <div className="collection-status" role="status">Loading {label.toLowerCase()}…</div>}
    {status === "error" && <div className="collection-status" role="alert">
      Could not load this page. <button className="secondary" onClick={() => setRetry(attempt => attempt + 1)}>Retry</button>
    </div>}
    <div className="collection-rows" role="region" aria-label={label + " rows"} tabIndex={0} ref={scroller}
      data-collection-key={key}
      aria-busy={status === "loading"}
      onScroll={event => {
        const bookmark = session.get(key);
        if (previous && bookmark?.signature === signature) bookmark.scroll = event.currentTarget.scrollTop;
      }}
      onFocusCapture={event => {
        const bookmark = session.get(key);
        const action = event.target.closest<HTMLElement>("[data-row-action]")?.dataset.rowAction;
        if (action && bookmark?.signature === signature) bookmark.focus = action;
      }}>
      {previous && (previous.rows.length ? render(previous.rows) : <p className="collection-empty">
        {previous.collectionTotal ? noMatches ?? "No matches. Change or clear the current filters." : empty}
      </p>)}
    </div>
    <Pager label={label} result={previous} size={size} choices={allowedSizes(scope.kind)} go={go} resize={resize} />
  </div>;
}

function pageNumbers(page: number, count: number) {
  if (count <= 7) return Array.from({ length: count }, (_, index) => index + 1);
  return [...new Set([1, 2, page - 1, page, page + 1, count - 1, count])]
    .filter(value => value >= 1 && value <= count).sort((a, b) => a - b);
}

function Pager({ label, result, size, choices, go, resize }: {
  label: string; result?: PageResult<unknown>; size: number; choices: number[];
  go: (page: number) => void; resize: (size: number) => void;
}) {
  const page = result?.page ?? null;
  const count = result?.pageCount ?? 0;
  const range = result?.range;
  const pages = page ? pageNumbers(page, count) : [];
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const dialogId = useId();
  const messageId = useId();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");

  return <footer className="collection-pager" aria-label={label + " pagination"}>
    <span role="status" aria-atomic="true" className="collection-range">
      {range ? <><strong>{number.format(range.start)}–{number.format(range.end)}</strong> of {number.format(result!.matchingTotal)}
        <span className="sr-only">. Page {page} of {count}.</span></> : result ? "0 of 0" : "—"}
    </span>
    <label>Rows per page <select value={size} onChange={event => resize(Number(event.target.value))}>
      {choices.map(choice => <option key={choice}>{choice}</option>)}
    </select></label>
    <nav aria-label="Pages">
      <button type="button" aria-label="Previous page" disabled={page === null || page <= 1} onClick={() => page && go(page - 1)}>‹</button>
      {pages.map((value, index) => <span className="pager-number" key={value}>
        {index > 0 && value - pages[index - 1] > 1 && <span aria-hidden="true">…</span>}
        <button type="button" aria-label={"Page " + value} aria-current={page === value ? "page" : undefined}
          onClick={() => go(value)}>{number.format(value)}</button>
      </span>)}
      <button type="button" aria-label="Next page" disabled={page === null || page >= count} onClick={() => page && go(page + 1)}>›</button>
      {page !== null && <button type="button" ref={trigger} onClick={() => {
        setValue(String(page));
        setError("");
        dialog.current?.showModal();
        requestAnimationFrame(() => { input.current?.focus(); input.current?.select(); });
      }}>Go to page…</button>}
    </nav>
    <dialog className="page-dialog" ref={dialog} aria-labelledby={dialogId} onClose={() => trigger.current?.focus({ preventScroll: true })}>
      <form onSubmit={event => {
        event.preventDefault();
        const desired = Number(value.trim());
        if (!/^\d+$/.test(value.trim()) || !Number.isSafeInteger(desired) || desired < 1 || desired > count) {
          setError("Enter a whole number from 1 to " + number.format(count) + ".");
          input.current?.focus();
          return;
        }
        dialog.current?.close();
        go(desired);
      }}>
        <h2 id={dialogId}>Go to page</h2>
        <label>Page number (1–{number.format(count)})
          <input ref={input} inputMode="numeric" autoComplete="off" value={value}
            aria-invalid={!!error} aria-describedby={messageId} onChange={event => { setValue(event.target.value); setError(""); }} />
        </label>
        <p id={messageId} role="alert">{error}</p>
        <div className="actions">
          <button type="button" className="secondary" onClick={() => dialog.current?.close()}>Cancel</button>
          <button className="primary">Go</button>
        </div>
      </form>
    </dialog>
  </footer>;
}
