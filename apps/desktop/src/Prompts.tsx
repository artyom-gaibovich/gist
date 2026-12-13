import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { Picker } from "./Picker";

export type Prompt = { id: string; name: string; body: string; primary: boolean };
export type Draft = { id?: string; instruction: string };
const empty = { name: "", body: "" };

// One submission owns its selection and extra instruction. Neither edits a template.
export function PromptFields({ items, draft, change }: {
  items: Prompt[]; draft: Draft; change: (draft: Draft) => void;
}) {
  const selected = items.find(p => p.id === draft.id) ?? items.find(p => p.primary);
  if (!selected) return <p role="alert">Выберите основной промпт в настройках.</p>;
  return <>
    <Picker label="Промпт" title={selected.name} options={items.map(p => p.name)} selected={[selected.name]}
      choose={name => change({ ...draft, id: items.find(p => p.name === name)?.id })} />
    <label>Дополнительный запрос · необязательно
      <textarea rows={2} placeholder="Например, выдели три главные мысли" spellCheck={false}
        value={draft.instruction} onChange={e => change({ ...draft, instruction: e.target.value })} />
    </label>
    <div className="reading">{selected.body}{draft.instruction.trim() && "\n\n" + draft.instruction}</div>
  </>;
}

function Preview({ items }: { items: Prompt[] }) {
  const [draft, setDraft] = useState<Draft>({ instruction: "" });
  return <section className="stack settings">
    <h2>Разовый запрос</h2>
    <p>Предпросмотр на Mac. Выбор промпта и дополнительный запрос действуют до закрытия и никуда не отправляются.</p>
    <PromptFields items={items} draft={draft} change={setDraft} />
  </section>;
}

export function Prompts() {
  const [items, setItems] = useState<Prompt[]>([]);
  const [current, setCurrent] = useState<Prompt>();
  const [fields, setFields] = useState(empty);
  const [removing, setRemoving] = useState(false);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const dirty = fields.name !== (current?.name ?? "") || fields.body !== (current?.body ?? "");

  function select(prompt?: Prompt) {
    setCurrent(prompt);
    setFields(prompt ? { name: prompt.name, body: prompt.body } : empty);
    setRemoving(false);
    setError("");
    setMessage("");
  }

  async function update(action: "save" | "delete" | "default" | "load") {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const edit = { action, id: current?.id, ...(action === "save" && fields) };
      const next = action === "load" ? await invoke<Prompt[]>("prompts") :
        await invoke<Prompt[]>("change_prompt", { edit });
      setItems(next);
      select(action === "save" ? next.find(p => p.name === fields.name.trim()) : next.find(p => p.primary));
      setMessage({ save: "Промпт сохранён", default: "Основной промпт изменён", delete: "Промпт удалён", load: "" }[action]);
    } catch (reason) { setError(String(reason)); }
    finally { setBusy(false); }
  }
  useEffect(() => { void update("load"); }, []);

  return <>
    <section className="stack settings">
      <header>
        <h2>Мои промпты</h2>
        <button className="secondary" disabled={busy || !items.length} onClick={() => select()}>Новый промпт</button>
      </header>
      {!!items.length && <>
        <div className="palette">
          {items.map(p => <button key={p.id} disabled={busy} aria-pressed={p.id === current?.id}
            onClick={() => select(p)}>{p.name}{p.primary && " ★"}</button>)}
        </div>
        <label>Название<input value={fields.name} disabled={busy || removing} placeholder="Название промпта"
          onChange={e => { setMessage(""); setError(""); setFields({ ...fields, name: e.target.value }); }} /></label>
        <label>Инструкция для модели
          <textarea rows={5} value={fields.body} disabled={busy || removing} spellCheck={false}
            placeholder="Что подготовить по транскрипции?"
            onChange={e => { setMessage(""); setError(""); setFields({ ...fields, body: e.target.value }); }} />
        </label>
        {current?.primary && <p>★ Основной промпт. Для удаления сначала назначьте другой.</p>}
        <div className="actions">
          {removing ? <>
            <button className="secondary danger" disabled={busy} onClick={() => void update("delete")}>Подтвердить удаление</button>
            <button disabled={busy} onClick={() => setRemoving(false)}>Отмена</button>
          </> : <>
            <button className="primary" disabled={busy} onClick={() => void update("save")}>Сохранить промпт</button>
            {current && !current.primary && <>
              <button className="secondary" disabled={busy || dirty} onClick={() => void update("default")}>Сделать основным</button>
              <button className="danger" disabled={busy} onClick={() => setRemoving(true)}>Удалить</button>
            </>}
            <button aria-expanded={preview} onClick={() => setPreview(!preview)}>
              {preview ? "Закрыть предпросмотр" : "Разовый запрос"}
            </button>
          </>}
        </div>
      </>}
      <p role="status">{message}</p>
      {error && <p role="alert">{error}</p>}
      {!items.length && error && <button className="secondary" onClick={() => void update("load")}>Повторить</button>}
    </section>
    {preview && <Preview items={items} />}
  </>;
}
