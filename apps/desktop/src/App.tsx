import { useNote, NoteFields, Composer, type Note, NoteList } from "./Notes";
import { Processing, type Job } from "./Processing";
import { listen } from "@tauri-apps/api/event";
import { Downloads } from "./Downloads";
import { Settings } from "./Appearance";
import { Picker } from "./Picker";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { useEffect, useRef, useState } from "react";
import "./App.css";
import { ModelSetup } from "./ModelSetup";

const paths = {
  upload: "M12 16V3M6 9l6-6 6 6M3 15v6h18v-6",
  copy: "M8 8h13v13H8ZM16 5V3H3v13h2",
  wave: "M2 10v4M7 6v12M12 2v20M17 5v14M22 9v6",
  plus: "M12 4v16M4 12h16",
  close: "M5 5l14 14M19 5 5 19",
  library: "M5 2h10l4 4v16H5ZM14 2v5h5M8 11h8M8 15h8M8 19h5",
  files: "M3 5a1 1 0 0 1 1-1h6l2 3h8a1 1 0 0 1 1 1v11H3Z",
  mic: "M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 10v2a7 7 0 0 0 14 0v-2M12 19v3M9 22h6",
  youtube: "M5 5h14q3 0 3 3v8q0 3-3 3H5q-3 0-3-3V8q0-3 3-3ZM10 9l5 3-5 3Z",
};

function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24"><path d={paths[name]} /></svg>;
}

export type RecordRow = {
  id: string;
  name: string;
  course: string;
  tags: string[];
  language: string;
  created: number;
};

function Detail({ row, back, compose }: { compose: () => void; row: RecordRow; back: () => void }) {
  const [text, setText] = useState<string>();
  useEffect(() => {
    invoke<string>("transcript", { id: row.id }).then(setText).catch(() => setText(""));
  }, [row.id]);

  return <>
    <button className="back" onClick={back}>← Транскрипции</button>
    <h1>{row.name}</h1>
    <Reading text={text} caption={`Транскрипция · ${row.language.toUpperCase()} · ${row.tags.join(", ")}`}>
      <span className="badge">{row.course}</span>
      <button className="primary" disabled={!text} onClick={compose}><Icon name="plus" />Создать заметку</button>
    </Reading>
  </>;
}

function Reading({ text, caption, children }: { text?: string; caption: string; children: React.ReactNode }) {
  const [result, setResult] = useState("");
  const reading = useRef<HTMLDivElement>(null);

  async function copy() {
    if (!text) return;
    setResult("Копируем…");
    try {
      await navigator.clipboard.writeText(text);
      setResult("Скопировано");
    } catch {
      if (reading.current) window.getSelection()?.selectAllChildren(reading.current);
      setResult("Не удалось скопировать. Выделите текст и нажмите ⌘C.");
    }
  }

  return <>
    <div className="actions">
      {children}
      <button className="secondary" disabled={!text || result === "Копируем…"} onClick={copy}>
        <Icon name="copy" />Скопировать текст
      </button>
    </div>
    <p role="status">{result}</p>
    <section>
      <p>{caption}</p>
      <div className="reading" ref={reading}>
        {text === undefined ? "Открываем запись…" : text || "Текст недоступен. Попробуйте распознать файл заново."}
      </div>
    </section>
  </>;
}

const filename = (path: string) => path.split("/").pop();

const sources = { files: "Файлы", mic: "Микрофон", youtube: "YouTube" };
const orders = ["Сначала новые", "Сначала старые"];
type Page = "notes" | "compose" | "library" | "settings" | "processing" | "downloads";

function App() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [noteId, setNoteId] = useState<string>();
  const note = notes.find(n => n.id === noteId);
  function openNote(id: string) { navigate("notes"); setNoteId(id); }
  function openRecord(id: string) { navigate("library"); setDetail(rows.find(r => r.id === id)); }
  const [origin, setOrigin] = useState<string>();
  const [settingsTab, setSettingsTab] = useState("Внешний вид");
  function provider() { setSettingsTab("Провайдер"); navigate("settings"); }
  function compose(id?: string) { setOrigin(id); navigate("compose"); }
  const [page, setPage] = useState<Page>("library");
  const [source, setSource] = useState<keyof typeof sources>("files");
  const [url, setUrl] = useState("");
  const [filters, setFilters] = useState<string[]>([]);
  const [order, setOrder] = useState(orders[0]);
  const [limit, setLimit] = useState(50);
  const [recent, setRecent] = useState<string[]>(() => JSON.parse(localStorage.getItem("recent") ?? "[]"));
  const [expanded, setExpanded] = useState(true);
  const [model, setModel] = useState<string>();
  const [files, setFiles] = useState<string[]>([]);
  const [course, setCourse] = useState("");
  const [tags, setTags] = useState("");
  const [rows, setRows] = useState<RecordRow[]>([]);
  const [detail, setDetail] = useState<RecordRow>();
  const linked = notes.filter(n => n.record === detail?.id);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [libraryError, setLibraryError] = useState("");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [combined, setCombined] = useState(false);
  const form = useNote(combined);
  function resetNote() { setCombined(false); form.change({ instruction: "" }); }
  const [retake, setRetake] = useState<Job>();
  const active = jobs.filter(j => ["running", "queued"].includes(j.status)).length;
  const [recording, setRecording] = useState(false);
  const busy = Boolean(progress) || recording;
  async function stop(discard: boolean) {
    try {
      return await invoke<string | null>("stop_recording", { discard });
    } finally { setRecording(false); }
  }

  const codes = [...new Set(rows.map(r => r.course))];
  const shortcuts = [...new Set([...recent.filter(c => codes.includes(c)), ...codes])].slice(0, 4);
  codes.sort((a,b) => a.localeCompare(b, "ru", {numeric: true}));
  const visible = rows.filter(r => !filters.length || filters.includes(r.course));
  if (order === orders[1]) visible.reverse();

  function remember(code: string) {
    const next = [code, ...shortcuts.filter(c => c !== code)].slice(0, 4);
    setRecent(next);
    localStorage.setItem("recent", JSON.stringify(next));
  }
  function navigate(next: Page) {
    if (!busy) resetNote();
    setDetail(undefined);
    setNoteId(undefined);
    setPage(next);
    window.scrollTo(0, 0);
  }
  function filter(code: string, multiple = false) {
    const next = !code ? [] : !multiple ? [code] :
      filters.includes(code) ? filters.filter(c => c !== code) : [...filters, code];
    setFilters(next);
    if (next.includes(code)) remember(code);
    if (next.length === 1 && !busy && !retake) setCourse(next[0]);
    setLimit(50);
    if (!multiple) navigate("library");
  }

  const revision = useRef(0);
  async function refresh() {
    const current = ++revision.current;
    try {
      const tasks = await invoke<Job[]>("jobs");
      const library = await invoke<RecordRow[]>("library");
      const saved = await invoke<Note[]>("notes");
      if (current !== revision.current) return;
      setNotes(saved);
      setJobs(tasks);
      setRows(library);
      setLibraryError("");
    } catch (reason) { setLibraryError(String(reason)); }
  }
  useEffect(() => {
    const events = listen("jobs-changed", () => void refresh());
    const errors = listen<string>("queue-error", e => setLibraryError(e.payload));
    void events.then(refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      for (const event of [events, errors]) void event.then(stop => stop());
    };
  }, []);
  useEffect(() => { void refresh(); }, [page]);

  async function add(paths?: string[]) {
    setError("");
    try {
      const selected = await invoke<string[]>(paths ? "check_files" : "pick_files", { paths });
      setFiles(old => [...new Set([...old, ...selected])]);
    } catch (reason) { setError(String(reason)); }
  }

  useEffect(() => {
    if (page !== "library" || source !== "files" || busy || detail || !expanded) return;
    const stop = getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type === "drop") void add(payload.paths);
    });
    return () => { void stop.then(unlisten => unlisten()); };
  }, [busy, detail, expanded, page, source]);

  function submitLabel() {
    if (source === "mic" && !recording) return "Начать запись";
    if (combined || retake?.destination) return "Распознать и создать заметку →";
    if (recording) return "Завершить и распознать";
    if (busy) return "Обработка…";
    return source === "files" && files.length > 1 ? "Создать транскрипции →" : "Создать транскрипцию →";
  }

  async function submit() {
    if (combined && !form.snapshot) return;
    const labels = tags.split(",").map(tag => tag.trim()).filter(Boolean);
    if (!course.trim() || !labels.length) {
      setError("Укажите код курса и хотя бы один тег.");
      return;
    }
    setError("");
    let inputs = source === "youtube" ? [url] : files;
    if (source === "mic") {
      setProgress(recording ? "Завершаем запись…" : "Проверяем микрофон…");
      try {
        if (!recording) {
          await invoke("start_recording", { model, course, tags: labels });
          setRecording(true);
          return;
        }
        const path = await stop(false);
        if (!path) return;
        inputs = [path];
      } catch (reason) { setError(String(reason)); return; }
      finally { setProgress(""); }
    }
    if (!inputs.length) { setError("Выберите файл."); return; }
    setProgress("Добавляем в очередь…");
    try {
      const kind = source === "files" ? "file" : source;
      const batch = inputs.map(value => ({ [kind]: value }));
      if (retake) {
        await invoke("retry_job", { id: retake.id, attempt: retake.attempt, replacement: batch[0], model });
        setRetake(undefined);
      } else {
        await invoke("enqueue", { sources: batch, model, course, tags: labels, note: form.snapshot ?? null });
      }
      if (source === "files") setFiles([]);
      if (source === "youtube") setUrl("");
      resetNote();
      remember(course);
      navigate("processing");
      await refresh();
    } catch (reason) { setError(String(reason)); }
    finally { setProgress(""); }
  }

  return <>
    <aside>
      <div className="brand"><Icon name="wave" />ReelText</div>
      <button className="primary" aria-expanded={expanded && !detail && page === "library"} aria-controls="intake"
        onClick={() => { navigate("library"); setExpanded(!expanded || !!detail || page !== "library"); }}>
        <Icon name="plus" />Новая транскрипция
      </button>
      <button className="nav" aria-current={page === "library" && "page"} onClick={() => navigate("library")}>
        <Icon name="library" />Транскрипции
      </button>
      {recording && <button className="nav" onClick={() => { navigate("library"); setExpanded(true); }}>● Идёт запись</button>}
      <button className="nav" aria-current={["notes","compose"].includes(page) && "page"} onClick={() => navigate("notes")}><Icon name="library" />Заметки</button>
      <button className="nav" aria-current={page === "processing" && "page"} onClick={() => navigate("processing")}>
        <Icon name="wave" />Обработка{active > 0 && <span className="badge">{active}</span>}
      </button>
      <button className="nav" aria-current={page === "downloads" && "page"} onClick={() => navigate("downloads")}>
        <Icon name="youtube" />Скачать с YouTube</button>
      <hr />
      <Picker label="Все курсы" title={"Все курсы · " + codes.length} options={codes}
        selected={filters} choose={filter} search />
      <p>Недавние курсы</p>
      {shortcuts.map(c => <button key={c} className="nav shortcut" aria-pressed={filters.includes(c)}
        onClick={() => filter(c)}><span>{c}</span></button>)}
      <hr />
      <button className="nav" aria-current={page === "settings" && "page"} onClick={() => navigate("settings")}>Настройки</button>
    </aside>
    <main id="library">
      <div hidden={page !== "settings"}><Settings tab={settingsTab} setTab={setSettingsTab} visible={page === "settings"}
        setup={() => { navigate("library"); setExpanded(true); }} /></div>
      <div hidden={page !== "downloads"}><Downloads /></div>
      {libraryError && <p role="alert">{libraryError}</p>}
      {page === "processing" && <Processing jobs={jobs} openNote={openNote} settings={provider} compose={compose} model={model} busy={busy} refresh={refresh}
        open={openRecord}
        setup={() => { navigate("library"); setExpanded(true); }}
        record={job => {
          setRetake(job); setCourse(job.course); setTags(job.tags.join(", "));
          setSource("mic"); setError(""); setExpanded(true); navigate("library");
        }} />}
      {note && <>
        <button className="back" onClick={() => navigate("notes")}>← Заметки</button>
        <h1>{note.snapshot.name}</h1>
        <Reading key={note.id} text={note.body} caption={note.snapshot.provider + " · " + note.snapshot.model + " · " + new Date(note.created * 1000).toLocaleString("ru-RU")}>
          {note.record ? <button className="back" onClick={() => openRecord(note.record!)}>{note.title}</button> :
            <span>{note.title} · Источник недоступен</span>}
        </Reading>
        <div className="stack">
          {note.snapshot.instruction && <div>Ваш запрос<div className="reading">{note.snapshot.instruction}</div></div>}
          <details><summary>Промпт</summary><div className="reading">{note.snapshot.body}</div></details>
          <button className="secondary" disabled={!note.record} onClick={() => compose(note.record!)}>Создать ещё одну заметку</button>
        </div>
      </>}
      {page === "notes" && !note && <>
        <header><h1>Заметки</h1><button className="primary" onClick={() => compose()}>＋ Новая заметка</button></header>
        {notes.length ? <NoteList notes={notes} open={openNote}/> : <p>Выберите готовую транскрипцию, чтобы получить первую заметку.</p>}
      </>}
      {page === "compose" && <Composer rows={rows} initial={origin} back={() => navigate("notes")}
        settings={provider} submitted={() => navigate("processing")} />}
      {detail && <Detail row={detail} compose={() => compose(detail.id)} back={() => setDetail(undefined)} />}
      {detail && linked.length > 0 && <><h2>Заметки по записи</h2><NoteList notes={linked} open={openNote}/></>}
      <div hidden={!!detail || page !== "library"}>
        <h1>Транскрипции</h1>
        <section id="intake" hidden={!expanded} aria-labelledby="intake-title">
          <header>
            <h2 id="intake-title">Новая транскрипция</h2>
            <button aria-label="Свернуть" onClick={() => setExpanded(false)}><Icon name="close" /></button>
          </header>
          <div className="inline-grid">
            <div className="stack">
              <div className="sources">
                {(Object.keys(sources) as (keyof typeof sources)[]).map(key =>
                  <button key={key} aria-pressed={source === key} disabled={busy}
                    onClick={() => { resetNote(); setSource(key); setRetake(undefined); setError(""); }}>
                    <Icon name={key} />{sources[key]}</button>)}
              </div>
              {source === "youtube" && <label>Ссылка на видео YouTube
                <input disabled={busy} value={url} onChange={e => setUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" />
              </label>}
              {retake && <p>Повтор записи · {retake.course}{retake.destination && " · Текст будет отправлен в " + retake.destination}</p>}
              {source === "mic" && <div className="drop capture"><Icon name="mic" />
                {recording ? <>Идёт запись
                  <button disabled={!!progress} onClick={() => void stop(true).then(() => { resetNote(); setRetake(undefined); }).catch(e => setError(String(e)))}>Отменить запись</button>
                </> : "Запись с микрофона"}</div>}
              {source === "files" && <>
              <button className="drop" disabled={busy} onClick={() => void add()}>
                <Icon name="upload" /><strong>Выберите или перетащите файлы</strong>
                <span>MP4, M4A, MP3, MOV, OGG, WAV · до 20 ГиБ</span>
              </button>
              {files.map(file => <div className="file" key={file}>{filename(file)}
                <button aria-label="Убрать файл" disabled={busy}
                  onClick={() => { setFiles(files.filter(f => f !== file)); setError(""); }}>
                  <Icon name="close" />
                </button>
              </div>)}
              </>}
            </div>
            <form className="stack" onSubmit={event => { event.preventDefault(); void submit(); }}>
              <div className="metadata">
                <div className="code">Код курса
                  <Picker label="Код курса" title={course || "Выберите"} options={codes}
                    disabled={busy || !!retake} selected={[course]} search create choose={setCourse} />
                </div>
                <label>Теги<input disabled={busy || !!retake} placeholder="Через запятую"
                  value={tags} onChange={event => setTags(event.target.value)} /></label>
              </div>
              {!retake && <label className="toggle"><input type="checkbox" checked={combined} disabled={!!progress}
                onChange={e => e.target.checked ? setCombined(true) : resetNote()} />Сразу создать заметку</label>}
              {combined && <NoteFields form={form} settings={provider} />}
              <button className="primary" disabled={!model || !!progress || (combined && !form.snapshot)}>
                {submitLabel()}
              </button>
            </form>
          </div>
          <ModelSetup onReady={setModel} busy={busy} />
        </section>
        {progress && <p role="status">{progress}</p>}
        {error && <p role="alert">{error}</p>}
        <div className="toolbar">
          <Picker label="Курс" title={filters.length > 1 ? "Выбрано курсов · " + filters.length : filters[0] || "Все курсы"}
            options={codes} selected={filters} search multiple choose={c => filter(c, true)} />
          <Picker label="Сортировка" title={order} options={orders} selected={[order]}
            choose={v => { setOrder(v); setLimit(50); }} />
        </div>
        <table aria-label="Библиотека">
          <thead><tr>
            <th>Название</th><th>Курс</th><th>Раздел</th><th>Порядок</th><th>Создано</th>
          </tr></thead>
          <tbody>
            {!visible.length && !libraryError && <tr><td colSpan={5}>Пока нет транскрипций</td></tr>}
            {visible.slice(0, limit).map(row => <tr key={row.id}>
              <td><button className="row-link" onClick={() => { remember(row.course); setDetail(row); window.scrollTo(0,0); }}>
                <Icon name="library" />{row.name}</button></td>
              <td><span className="badge">{row.course}</span></td><td>—</td><td>—</td>
              <td>{new Date(row.created * 1000).toLocaleDateString("ru-RU")}</td>
            </tr>)}
          </tbody>
        </table>
        {visible.length > limit && <button className="secondary more" onClick={() => setLimit(limit + 50)}>Показать ещё</button>}
      </div>
    </main>
  </>;
}

export default App;
