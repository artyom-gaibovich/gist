import { Channel, invoke } from "@tauri-apps/api/core";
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

type RecordRow = {
  id: string;
  name: string;
  course: string;
  tags: string[];
  language: string;
  created: number;
};

function Detail({ row, back }: { row: RecordRow; back: () => void }) {
  const [text, setText] = useState<string>();
  const [result, setResult] = useState("");
  const reading = useRef<HTMLDivElement>(null);

  useEffect(() => {
    invoke<string>("transcript", { id: row.id }).then(setText).catch(() => setText(""));
  }, [row.id]);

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
    <button className="back" onClick={back}>← Транскрипции</button>
    <h1>{row.name}</h1>
    <div className="actions">
      <span className="badge">{row.course}</span>
      <button className="secondary" disabled={!text || result === "Копируем…"} onClick={copy}>
        <Icon name="copy" />Скопировать текст
      </button>
      <button className="primary" disabled><Icon name="plus" />Создать заметку</button>
    </div>
    <p role="status">{result}</p>
    <section>
      <p>Транскрипция · {row.language.toUpperCase()} · {row.tags.join(", ")}</p>
      <div className="reading" ref={reading}>
        {text === undefined ? "Открываем запись…" : text || "Текст недоступен. Попробуйте распознать файл заново."}
      </div>
    </section>
  </>;
}

const filename = (path: string) => path.split("/").pop();

function App() {
  const [expanded, setExpanded] = useState(true);
  const [model, setModel] = useState<string>();
  const [files, setFiles] = useState<string[]>([]);
  const [course, setCourse] = useState("");
  const [tags, setTags] = useState("");
  const [rows, setRows] = useState<RecordRow[]>([]);
  const [detail, setDetail] = useState<RecordRow>();
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [libraryError, setLibraryError] = useState("");
  const busy = Boolean(progress);

  async function refresh() {
    try {
      setRows(await invoke<RecordRow[]>("library"));
      setLibraryError("");
    } catch (reason) { setLibraryError(String(reason)); }
  }
  useEffect(() => { void refresh(); }, []);

  async function add(paths?: string[]) {
    setError("");
    try {
      const selected = await invoke<string[]>(paths ? "check_files" : "pick_files", { paths });
      setFiles(old => [...new Set([...old, ...selected])]);
    } catch (reason) { setError(String(reason)); }
  }

  useEffect(() => {
    if (busy || detail || !expanded) return;
    const stop = getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type === "drop") void add(payload.paths);
    });
    return () => { void stop.then(unlisten => unlisten()); };
  }, [busy, detail, expanded]);

  async function submit() {
    const labels = tags.split(",").map(tag => tag.trim()).filter(Boolean);
    if (!files.length || !course.trim() || !labels.length) {
      setError("Выберите файл, укажите код курса и хотя бы один тег.");
      return;
    }
    setError("");
    const failures: string[] = [];
    for (const path of files) {
      const channel = new Channel<string>();
      const update = (stage: string) => setProgress(`${stage} · ${filename(path)}`);
      channel.onmessage = update;
      update("Подготавливаем файл");
      try {
        await invoke("transcribe", { path, model, course, tags: labels, progress: channel });
        setFiles(old => old.filter(file => file !== path));
        await refresh();
      } catch (reason) {
        failures.push(`${filename(path)} — ${reason}`);
      }
    }
    setProgress("");
    setError(failures.join("\n"));
  }

  return <>
    <aside>
      <div className="brand"><Icon name="wave" />ReelText</div>
      <button className="primary" aria-expanded={expanded && !detail} aria-controls="intake"
        onClick={() => { setDetail(undefined); setExpanded(!expanded || Boolean(detail)); }}>
        <Icon name="plus" />Новая транскрипция
      </button>
      <a href="#library" aria-current="page" onClick={() => setDetail(undefined)}>
        <Icon name="library" />Транскрипции
      </a>
    </aside>
    <main id="library">
      {detail && <Detail row={detail} back={() => setDetail(undefined)} />}
      <div hidden={Boolean(detail)}>
        <h1>Транскрипции</h1>
        <section id="intake" hidden={!expanded} aria-labelledby="intake-title">
          <header>
            <h2 id="intake-title">Новая транскрипция</h2>
            <button aria-label="Свернуть" onClick={() => setExpanded(false)}><Icon name="close" /></button>
          </header>
          <div className="inline-grid">
            <div className="stack">
              <div className="sources">
                <button aria-pressed="true" onClick={() => void add()} disabled={busy}><Icon name="files" />Файлы</button>
                <button disabled><Icon name="mic" />Микрофон</button>
                <button disabled><Icon name="youtube" />YouTube</button>
              </div>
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
            </div>
            <form className="stack" onSubmit={event => { event.preventDefault(); void submit(); }}>
              <div className="metadata">
                <label>Код курса<input disabled={busy} list="codes" placeholder="Например, ИТ"
                  value={course} onChange={event => setCourse(event.target.value)} /></label>
                <datalist id="codes">{[...new Set(rows.map(r => r.course))].map(code =>
                  <option value={code} key={code} />)}</datalist>
                <label>Теги<input disabled={busy} placeholder="Через запятую"
                  value={tags} onChange={event => setTags(event.target.value)} /></label>
              </div>
              <label className="toggle"><input type="checkbox" disabled />Сразу создать заметку</label>
              <button className="primary" disabled={!model || busy}>
                {busy ? "Обработка…" : files.length > 1 ? "Создать транскрипции →" : "Создать транскрипцию →"}
              </button>
            </form>
          </div>
          <ModelSetup onReady={setModel} busy={busy} />
        </section>
        {progress && <p role="status">{progress}</p>}
        {error && <p role="alert">{error}</p>}
        {libraryError && <p role="alert">{libraryError}</p>}
        <table aria-label="Библиотека">
          <thead><tr>
            <th>Название</th><th>Курс</th><th>Раздел</th><th>Порядок</th><th>Создано</th>
          </tr></thead>
          <tbody>
            {!rows.length && !libraryError && <tr><td colSpan={5}>Пока нет транскрипций</td></tr>}
            {rows.map(row => <tr key={row.id}>
              <td><button className="row-link" onClick={() => { setDetail(row); window.scrollTo(0,0); }}>
                <Icon name="library" />{row.name}</button></td>
              <td><span className="badge">{row.course}</span></td><td>—</td><td>—</td>
              <td>{new Date(row.created * 1000).toLocaleDateString("ru-RU")}</td>
            </tr>)}
          </tbody>
        </table>
      </div>
    </main>
  </>;
}

export default App;
