import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import type { RecordRow } from "./App";
import { Picker } from "./Picker";
import { PromptFields, type Draft, type Prompt } from "./Prompts";
import type { Profile } from "./Provider";

export type Snapshot = { provider: string; model: string; name: string; body: string; instruction: string };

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
    { provider: profile.name, model: profile.model, name: prompt.name, body: prompt.body, instruction: draft.instruction } : undefined;
  return { profile, items, draft, change, error, snapshot };
}

export function NoteFields({ form, settings }: {form: ReturnType<typeof useNote>; settings: () => void}) {
  const { profile, items, draft, change, error } = form;
  return <div className="stack note-fields">
    {profile && <>
      <PromptFields items={items} draft={draft} change={change} />
      <p>Whisper runs on your Mac. Each selected transcript, prompt, and request will be sent to {profile.name} · {profile.model} ({profile.url}). The provider may charge for generation.</p>
      {!profile.configured && <p role="alert">Add an API key.</p>}
      {!profile.model && <p role="alert">Select a model.</p>}
    </>}
    {error && <p role="alert">{error}</p>}
    <button className="back" type="button" onClick={settings}>Provider settings →</button>
  </div>;
}

export function Composer({ rows, initial, back, settings, submitted }: {
  rows: RecordRow[]; initial?: string; back: () => void; settings: () => void; submitted: () => void;
}) {
  const [id, select] = useState(initial);
  const [valid, setValid] = useState<boolean>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const form = useNote(true);
  const labels = rows.map((r,i) => r.name + " · " + r.course + " · №" + (rows.length-i));
  const title = labels[rows.findIndex(r => r.id === id)];
  useEffect(() => {
    if (!id) return;
    let active = true;
    invoke<string>("transcript", { id }).then(text => { if (active) setValid(!!text.trim()); })
      .catch(() => { if (active) setValid(false); });
    return () => { active = false; };
  }, [id]);
  async function submit() {
    if (!title || !valid || !form.snapshot || pending) return;
    setPending(true);
    try { await invoke("create_note", { id, note: form.snapshot }); submitted(); }
    catch (e) { setError(String(e)); setPending(false); }
  }
  return <>
    <button className="back" onClick={back}>← Notes</button>
    <h1>New note</h1>
    <section className="stack">
      Transcript
      <Picker label="Transcript" title={title || "Select a recording"} search placeholder="Search by title or code"
        options={labels} selected={title ? [title] : []} choose={label => {
          const next = rows[labels.indexOf(label)].id;
          if (next !== id) { setValid(undefined); select(next); setError(""); }
        }} />
      {!rows.length && <p>Create a transcript first.</p>}
      {id && (!title || valid === false) && <p role="alert">Transcript unavailable. Select another recording.</p>}
      <NoteFields form={form} settings={settings} />
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={!title || !valid || !form.snapshot || pending} onClick={submit}>Create note →</button>
    </section>
  </>;
}

export type Note = { id: string; record: string | null; title: string; snapshot: Snapshot; body: string; created: number };

export function NoteList({ notes, open }: { notes: Note[]; open: (id: string) => void }) {
  return <div className="stack">{notes.map(n =>
    <button className="note-row" key={n.id} onClick={() => open(n.id)}>
      <strong>{n.snapshot.name} · {n.title}</strong>
      <span>{n.body.slice(0,110)}{n.body.length > 110 && "…"}</span>
      <small>{n.snapshot.provider} · {n.snapshot.model} · {new Date(n.created * 1000).toLocaleString("en")}</small>
    </button>)}</div>;
}
