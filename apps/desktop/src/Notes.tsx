import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { PageResult, Revision } from "./Pagination";
import { Picker } from "./Picker";
import { PromptFields, type Draft, type Prompt } from "./Prompts";
import type { Profile } from "./Provider";

export type Snapshot = { provider: string; model: string; output_limit: number; name: string; body: string; instruction: string };

export function useNote(enabled: boolean) {
  const [profile, setProfile] = useState<Profile>();
  const [items, setItems] = useState<Prompt[]>([]);
  const [draft, change] = useState<Draft>({ instruction: "" });
  const [error, setError] = useState("");
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    setProfile(undefined);
    setError("");
    Promise.all([invoke<Profile>("profile"), invoke<Prompt[]>("prompts")])
      .then(([next, prompts]) => {
        if (active) { setProfile(next); setItems(prompts); }
      }).catch(e => { if (active) setError(String(e)); });
    return () => { active = false; };
  }, [enabled]);
  const prompt = items.find(p => p.id === draft.id) ?? items.find(p => p.primary);
  const snapshot = enabled && profile?.configured && profile.model && prompt ?
    { provider: profile.name, model: profile.model, output_limit: profile.output_limit, name: prompt.name, body: prompt.body, instruction: draft.instruction } : undefined;
  return { profile, items, draft, change, error, snapshot };
}

export function NoteFields({ form, settings }: {form: ReturnType<typeof useNote>; settings: () => void}) {
  const { profile, items, draft, change, error } = form;
  return <div className="stack note-fields">
    {profile && <>
      <PromptFields items={items} draft={draft} change={change} />
      <p>Whisper runs on your Mac. Each selected transcript, prompt, and request will be sent to {profile.name} · {profile.model} ({profile.url}). The provider may charge for generation.</p>
      <p>Maximum output tokens · {profile.output_limit.toLocaleString("en")}</p>
      {!profile.configured && <p role="alert">Add an API key.</p>}
      {!profile.model && <p role="alert">Select a model.</p>}
    </>}
    {error && <p role="alert">{error}</p>}
    <button className="back" type="button" onClick={settings}>Provider settings →</button>
  </div>;
}

export type RecordSummary = { id: string; name: string; course: string; created: number };
type Source = RecordSummary & { usable: boolean };
const sourceLabel = (record: RecordSummary) =>
  record.name + " · " + record.course + " · " + new Date(record.created * 1000).toLocaleDateString("en") + " · " + record.id.slice(-8);

export function toggleCourse(courses: string[], code: string) {
  if (!code) return [];
  return courses.includes(code) ? courses.filter(value => value !== code) : [...courses, code];
}

type Search = { courses: string[]; term: string; page: number };
type Choice = { id: string; course?: string };
type ComposerProps = {
  initial?: string;
  initialCourses: string[];
  codes: string[];
  back: () => void;
  backLabel: string;
  settings: () => void;
  submitted: () => void;
  revision: Revision;
};

export function Composer({ initial, initialCourses, codes, back, backLabel, settings, submitted, revision }: ComposerProps) {
  const form = useNote(true);
  const [query, setQuery] = useState<Search>(() => ({ courses: initial ? [] : [...initialCourses], term: "", page: 1 }));
  const [choice, setChoice] = useState<Choice | undefined>(() => initial ? { id: initial } : undefined);
  const [lookup, setLookup] = useState<{ choice: Choice; version: number; source?: Source | null }>();
  const [page, setPage] = useState<{ query: Search; version: number; data?: PageResult<RecordSummary> }>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const search = useRef<HTMLInputElement>(null);
  const { courses, term } = query;
  const { version, current } = revision;
  const response = page?.query === query && page.version === version ? page : undefined;
  const result = response?.data;
  const checked = lookup && lookup.choice === choice && lookup.version === version ? lookup : undefined;
  const source = checked?.source;
  const eligible = source?.usable && source.id === choice?.id && (!courses.length || courses.includes(source.course));

  useEffect(() => {
    if (version < 0) return;
    let active = true;
    function accept(data?: PageResult<RecordSummary>) {
      if (active && current() === version) setPage({ query, version, data });
    }
    invoke<PageResult<RecordSummary>>("note_sources_page", query).then(accept, () => accept());
    return () => { active = false; };
  }, [query, version, current]);

  useEffect(() => {
    if (!choice || version < 0) return;
    let active = true;
    const requested = choice;
    function accept(source?: Source | null) {
      if (active && current() === version) setLookup({ choice: requested, version, source });
    }
    invoke<Source | null>("note_source", { id: choice.id }).then(accept, () => accept());
    return () => { active = false; };
  }, [choice, version, current]);

  function changeCourses(code: string) {
    const next = toggleCourse(courses, code);
    setQuery({ courses: next, term, page: 1 });
    setError("");
    if (!choice) return;
    const course = source?.course ?? choice.course;
    if (next.length && (!course || !next.includes(course))) {
      setChoice(undefined);
      setError("The previous transcript is outside these courses. Choose another.");
    } else {
      // A new object invalidates any pending check, including A → B → A.
      setChoice({ ...choice, course });
    }
  }

  async function submit() {
    if (!eligible || !source || !form.snapshot || submitting.current || current() !== version) return;
    submitting.current = true;
    setPending(true);
    setError("");
    try {
      await invoke("create_note", { id: source.id, courses, note: form.snapshot });
      submitted();
    } catch (reason) {
      setError(String(reason));
      setChoice(undefined);
      setQuery({ ...query });
      submitting.current = false;
      setPending(false);
    }
  }

  function move(page: number) {
    setQuery({ ...query, page });
    search.current?.focus();
  }

  return <div className="collection-page composer">
    <header>
      <h1>New note</h1>
      <button className="back" disabled={pending} onClick={back} title={"Back to " + backLabel}>Cancel</button>
    </header>
    <div className="composer-columns">
      <section className="stack">
        <div className="code">Course
          <Picker label="Course" title={courses.join(" + ") || "All courses"} options={codes}
            selected={courses} multiple search choose={changeCourses} disabled={pending} />
        </div>
        <label>Source transcript
          <input ref={search} autoFocus disabled={pending} placeholder="Search by title or code" value={term}
            onChange={event => setQuery({ courses, term: event.target.value, page: 1 })} />
        </label>
        {!response ? <p role="status">Loading transcripts…</p> : !result ?
          <div role="alert">Could not load transcripts. <button className="secondary" onClick={() => move(query.page)}>Retry</button></div> :
          !result.range ? <p role="status">{result.collectionTotal ? "No matching transcripts. Change the course or search." : "Create a transcript first."}</p> :
          <>
            <div className="picker-pages">
              <p role="status">{result.range.start}–{result.range.end} of {result.matchingTotal}</p>
              {result.pageCount > 1 && <>
                <button className="secondary" disabled={pending || result.page === 1} onClick={() => move(result.page! - 1)}>Previous</button>
                <button className="secondary" disabled={pending || result.page === result.pageCount} onClick={() => move(result.page! + 1)}>Next</button>
              </>}
            </div>
            <div className="source-list" key={JSON.stringify(query)}>
              {result.rows.map(row => <button key={row.id} disabled={pending} aria-pressed={choice?.id === row.id}
                aria-label={sourceLabel(row)} onClick={() => { setChoice({ id: row.id, course: row.course }); setError(""); }}>
                <span>{row.name}<small>{row.course} · {new Date(row.created * 1000).toLocaleDateString("en")} · {row.id.slice(-8)}</small></span>
                {choice?.id === row.id && <b aria-hidden="true">✓</b>}
              </button>)}
            </div>
          </>}
      </section>
      <section className="stack composer-fields">
        <div className="chosen-source" role="status">
          {!choice ? "Select a transcript to review its course." : !checked ? "Checking transcript…" :
            source === undefined ? <>Could not check the transcript. <button onClick={() => setChoice({ ...choice })}>Retry</button></> :
            !eligible ? "Transcript unavailable. Select another recording." :
            <><span className="badge">{source.course}</span> {source.name}
              <small>{source.id.slice(-8)} · {new Date(source.created * 1000).toLocaleDateString("en")}</small></>}
        </div>
        <div className="composer-prompt" inert={pending}>
          <NoteFields form={form} settings={settings} />
        </div>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={!eligible || !form.snapshot || pending} onClick={submit}>
          {pending ? "Creating…" : "Create note →"}
        </button>
      </section>
    </div>
  </div>;
}

type NoteIdentity = { id: string; record: string | null; title: string; sourceLabel: string; course: string | null; created: number };
export type Note = NoteIdentity & { document: import("./document").Projection | null; snapshot: Snapshot; body: string };
export type NoteSummary = NoteIdentity & { prompt: string; provider: string; model: string; preview: string };
type NoteRows = { notes: NoteSummary[]; open: (id: string) => void };

export function NoteTable({ notes, open, icon }: NoteRows & { icon: ReactNode }) {
  const [preview, setPreview] = useState<{ id: string; left: number; top: number; above: boolean }>();
  const hover = useRef<number | undefined>(undefined);
  useEffect(() => {
    function hide() {
      window.clearTimeout(hover.current);
      setPreview(undefined);
    }
    window.addEventListener("resize", hide);
    document.addEventListener("scroll", hide, true);
    return () => {
      window.clearTimeout(hover.current);
      window.removeEventListener("resize", hide);
      document.removeEventListener("scroll", hide, true);
    };
  }, []);
  function show(button: HTMLElement, id: string) {
    if (!button.isConnected) return;
    const rect = button.getBoundingClientRect();
    const above = rect.bottom > window.innerHeight / 2;
    setPreview({ id, left: rect.left, top: above ? rect.top - 5 : rect.bottom + 5, above });
  }
  return <table className="notes-table" aria-label="Notes">
    <thead><tr><th>Note title</th><th>Course</th><th>Template</th><th>Created</th></tr></thead>
    <tbody>{notes.map(n => {
      const course = n.course || "Unknown";
      const date = new Date(n.created * 1000).toLocaleDateString("en");
      const source = n.record ? n.sourceLabel : "Source unavailable";
      const excerpt = n.preview || "Preview unavailable";
      return <tr key={n.id} data-row-id={n.id}
        onMouseEnter={event => {
          const button = event.currentTarget.querySelector("button")!;
          hover.current = window.setTimeout(() => show(button, n.id), 420);
        }}
        onMouseLeave={() => { window.clearTimeout(hover.current); setPreview(undefined); }}
        onClick={event => {
          const button = event.currentTarget.querySelector("button")!;
          if (!button.contains(event.target as Node)) {
            button.focus({ preventScroll: true });
            button.click();
          }
        }}>
        <td>
          <button className="row-link" data-row-action={"note:" + n.id} onClick={() => open(n.id)}
            onFocus={event => show(event.currentTarget, n.id)} onBlur={() => setPreview(undefined)}
            onKeyDown={event => {
              if (event.key === "Escape") { window.clearTimeout(hover.current); setPreview(undefined); }
            }}
            aria-label={[n.title, course, "Source transcript · " + source, n.prompt, date, excerpt].join(". ")}>
            {icon}<span><strong>{n.title}</strong><small><b>Source</b> · {source}</small></span>
          </button>
          {preview?.id === n.id && <div className="note-preview" aria-hidden="true"
            style={{ left: preview.left, top: preview.top, transform: preview.above ? "translateY(-100%)" : undefined }}>
            <b>{n.title}</b><div>{course} · {date}</div>
            <div>Source transcript · {n.sourceLabel}{!n.record && " · Unavailable"}</div>
            <div>Template · {n.prompt}</div><div>{excerpt}</div>
          </div>}
        </td>
        <td className="course-cell"><span className="badge">{course}</span></td>
        <td><span>{n.prompt}</span></td>
        <td>{date}</td>
      </tr>;
    })}</tbody>
  </table>;
}

export function NoteList({ notes, open }: NoteRows) {
  return <div className="stack">{notes.map(n =>
    <button className="note-row" key={n.id} data-row-id={n.id} data-row-action={"note:" + n.id} onClick={() => open(n.id)}>
      <strong>{n.title}</strong>
      <span>{n.preview || "Preview unavailable"}</span>
      <small>{n.prompt} · {n.provider} · {n.model} · {new Date(n.created * 1000).toLocaleString("en")}</small>
    </button>)}</div>;
}
