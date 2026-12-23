import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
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

export function Composer({ initial, back, backLabel, settings, submitted, revision }: {
  initial?: string; back: () => void; backLabel: string; settings: () => void; submitted: () => void; revision: Revision;
}) {
  const [id, select] = useState(initial);
  const [selected, setSelected] = useState<{ id: string; source: Source | null }>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const form = useNote(true);
  const [query, setQuery] = useState({ term: "", page: 1 });
  const [picker, setPicker] = useState<{ query: typeof query; data?: PageResult<RecordSummary>; error?: boolean }>();
  const [retry, setRetry] = useState(0);
  const result = picker?.query === query ? picker.data : undefined;
  const pickerError = picker?.query === query && picker.error;
  const source = selected?.id === id ? selected?.source : undefined;
  const title = source ? sourceLabel(source) : undefined;
  const choices = new Map(result?.rows.map(row => [row.id, sourceLabel(row)]));

  useEffect(() => {
    let active = true;
    const version = revision.current();
    invoke<PageResult<RecordSummary>>("note_sources_page", query)
      .then(data => { if (active && revision.current() === version) setPicker({ query, data }); },
        () => { if (active && revision.current() === version) setPicker({ query, error: true }); });
    return () => { active = false; };
  }, [query, retry, revision.current, revision.version]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    const version = revision.current();
    invoke<Source | null>("note_source", { id })
      .then(source => { if (active && revision.current() === version) setSelected({ id, source }); },
        () => { if (active && revision.current() === version) setSelected({ id, source: null }); });
    return () => { active = false; };
  }, [id, revision.current, revision.version]);
  async function submit() {
    if (!id || !source?.usable || !form.snapshot || pending) return;
    setPending(true);
    try { await invoke("create_note", { id, note: form.snapshot }); submitted(); }
    catch (e) { setError(String(e)); setPending(false); }
  }
  return <>
    <button className="back" onClick={back}>← {backLabel}</button>
    <h1>New note</h1>
    <section className="stack">
      Transcript
      <Picker label="Transcript" title={title || "Select a recording"} search placeholder="Search by title or code"
        options={[...choices.keys()]} selected={id ? [id] : []} optionLabel={key => choices.get(key) ?? key} choose={next => {
          if (next !== id) { select(next); setSelected(undefined); setError(""); }
        }} results={{
          search: term => setQuery({ term, page: 1 }),
          move: page => setQuery(previous => ({ ...previous, page })),
          page: result?.page ?? 1, count: result?.pageCount ?? 0,
          status: pickerError ? "Could not load transcripts." : !result ? "Loading transcripts…" :
            result.range ? result.range.start + "–" + result.range.end + " of " + result.matchingTotal :
              result.collectionTotal ? "No matches" : "Create a transcript first.",
          retry: pickerError ? () => { setPicker(undefined); setRetry(current => current + 1); } : undefined,
        }} />
      {id && selected?.id === id && !source?.usable && <p role="alert">Transcript unavailable. Select another recording.</p>}
      <NoteFields form={form} settings={settings} />
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={!source?.usable || !form.snapshot || pending} onClick={submit}>Create note →</button>
    </section>
  </>;
}

export type Note = { document: import("./document").Projection | null; id: string; record: string | null; title: string; snapshot: Snapshot; body: string; created: number };
export type NoteSummary = { id: string; record: string | null; title: string; prompt: string; provider: string; model: string; preview: string; created: number };

export function NoteList({ notes, open }: { notes: NoteSummary[]; open: (id: string) => void }) {
  return <div className="stack">{notes.map(n =>
    <button className="note-row" key={n.id} data-row-id={n.id} data-row-action={"note:" + n.id} onClick={() => open(n.id)}>
      <strong>{n.prompt} · {n.title}</strong>
      <span>{n.preview || "Preview unavailable"}</span>
      <small>{n.provider} · {n.model} · {new Date(n.created * 1000).toLocaleString("en")}</small>
    </button>)}</div>;
}
