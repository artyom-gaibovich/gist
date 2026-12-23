import { NoteReader } from "./NoteReader";
import { useNote, NoteFields, Composer, type Note, type NoteSummary, type RecordSummary, NoteList, NoteTable, toggleCourse } from "./Notes";
import { Processing, type Job } from "./Processing";
import { listen } from "@tauri-apps/api/event";
import { Downloads } from "./Downloads";
import { Settings } from "./Appearance";
import { Picker } from "./Picker";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import "./App.css";
import { ModelSetup } from "./ModelSetup";
import { Collection, type CollectionSession, type Revision } from "./Pagination";

const paths = {
  upload: "M12 16V3M6 9l6-6 6 6M3 15v6h18v-6",
  copy: "M8 8h13v13H8ZM16 5V3H3v13h2",
  wave: "M2 10v4M7 6v12M12 2v20M17 5v14M22 9v6",
  plus: "M12 4v16M4 12h16",
  close: "M5 5l14 14M19 5 5 19",
  library: "M5 2h10l4 4v16H5ZM14 2v5h5M8 11h8M8 15h8M8 19h5",
  transcripts: "M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM6 9h12M6 13h8",
  notes: "M12 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M15 5l4 4m-9 5 1-4 8-8 4 4-8 8-5 1Z",
  files: "M3 5a1 1 0 0 1 1-1h6l2 3h8a1 1 0 0 1 1 1v11H3Z",
  mic: "M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 10v2a7 7 0 0 0 14 0v-2M12 19v3M9 22h6",
  youtube: "M5 5h14q3 0 3 3v8q0 3-3 3H5q-3 0-3-3V8q0-3 3-3ZM10 9l5 3-5 3Z",
};

function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24"><path d={paths[name]} /></svg>;
}

type TranscriptDetail = RecordSummary & {
  tags: string[];
  language: string;
  text: string;
};

function Reading({ text, caption, children }: { text?: string; caption: string; children: React.ReactNode }) {
  const [result, setResult] = useState("");
  const reading = useRef<HTMLDivElement>(null);

  async function copy() {
    if (!text) return;
    setResult("Copying…");
    try {
      await navigator.clipboard.writeText(text);
      setResult("Copied");
    } catch {
      if (reading.current) window.getSelection()?.selectAllChildren(reading.current);
      setResult("Could not copy. Select the text and press ⌘C.");
    }
  }

  return <>
    <div className="actions">
      {children}
      <button className="secondary" disabled={!text || result === "Copying…"} onClick={copy}>
        <Icon name="copy" />Copy text
      </button>
    </div>
    <p role="status">{result}</p>
    <section>
      <p>{caption}</p>
      <div className="reading" ref={reading}>
        {text === undefined ? "Opening recording…" : text || "Transcript unavailable. Try transcribing the file again."}
      </div>
    </section>
  </>;
}

const filename = (path: string) => path.split("/").pop();

const sources = { files: "Files", mic: "Microphone", youtube: "YouTube" };
const orders = ["Newest first", "Oldest first"];
type Page = "notes" | "compose" | "library" | "settings" | "processing" | "downloads";
type Document = { kind: "transcript" | "note"; id: string };
type Route = { page: Page; document?: Document; origin?: string; previous?: Route; scroll?: number; readerFocus?: string };
type WorkspaceSummary = { courses: string[]; noteCourses: string[]; activeJobs: number };

function routeLabel(route: Route | undefined, fallback: string) {
  if (route?.document) return route.document.kind === "transcript" ? "Transcript" : "Note";
  if (route?.page === "library") return "Transcripts";
  if (route?.page === "processing") return "Processing";
  if (route?.page === "notes") return "Notes";
  return fallback;
}

function DocumentReader({ route, revision, session, back, compose, openRecord, openNote }: {
  route: Route; revision: Revision; session: CollectionSession; back: () => void;
  compose: (id: string) => void; openRecord: (id: string) => void; openNote: (id: string) => void;
}) {
  const { kind, id } = route.document!;
  const [detail, setDetail] = useState<TranscriptDetail | Note | null>();
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  const loaded = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (loaded.current || revision.version < 0) return;
    let active = true;
    const version = revision.current();
    invoke<TranscriptDetail | Note | null>(kind === "transcript" ? "transcript_detail" : "note_detail", { id })
      .then(data => {
        if (!active || version !== revision.current()) return;
        loaded.current = true;
        setDetail(data);
        setError(false);
      }, () => {
        if (active && version === revision.current()) setError(true);
      });
    return () => { active = false; };
  }, [attempt, id, kind, revision.version, revision.current]);
  useLayoutEffect(() => {
    if (detail === undefined) return;
    window.scrollTo(0, route.scroll ?? 0);
    const previousFocus = route.readerFocus && document.querySelector<HTMLElement>(
      '[data-reader-action="' + CSS.escape(route.readerFocus) + '"]',
    );
    (previousFocus || heading.current)?.focus({ preventScroll: true });
  }, [detail, route.readerFocus, route.scroll]);
  const backLabel = routeLabel(route.previous, kind === "transcript" ? "Transcripts" : "Notes");

  return <>
    <button className="back" onClick={back}>← {backLabel}</button>
    {error ? <div role="alert">Could not open this document.
      <button className="secondary" onClick={() => { setError(false); retry(value => value + 1); }}>Retry</button>
    </div> : detail === undefined ? <p role="status">Opening document…</p> :
      detail === null ? <h1 tabIndex={-1} ref={heading}>Document unavailable</h1> : "text" in detail ? <>
        <h1 tabIndex={-1} ref={heading}>{detail.name}</h1>
        <Reading text={detail.text} caption={`Transcript · ${detail.language.toUpperCase()} · ${detail.tags.join(", ")}`}>
          <span className="badge">{detail.course}</span>
          <button className="primary" data-reader-action="create" disabled={!detail.text} onClick={() => compose(id)}>
            <Icon name="plus" />Create note
          </button>
        </Reading>
        <div className="linked-notes">
          <h2>Notes for this transcript</h2>
          <Collection<NoteSummary> label="Linked notes" empty="No notes for this transcript" scope={{ kind: "linkedNotes", recordId: id }}
            revision={revision} session={session} render={notes => <NoteList notes={notes} open={openNote} />} />
        </div>
      </> : <>
        <div className="note-info">
          <h1 tabIndex={-1} ref={heading} title={detail.title}>{detail.title}</h1>
          {detail.record ? <button className="back" title={detail.sourceLabel} data-reader-action="source" onClick={() => openRecord(detail.record!)}>Source · {detail.sourceLabel}</button> :
            <span>Source unavailable</span>}
          <details onKeyDown={event=>{
            if(event.key==="Escape"){
              event.currentTarget.open=false;
              event.currentTarget.querySelector("summary")?.focus();
            }
          }}>
            <summary>Note details</summary>
            <div className="stack">
              <strong>{detail.title}</strong>
              <p>{detail.course || "Unknown course"} · {detail.snapshot.name}</p>
              <p>Source transcript · {detail.sourceLabel}{!detail.record && " · Unavailable"}</p>
              <p>{detail.snapshot.provider} · {detail.snapshot.model} · {new Date(detail.created * 1000).toLocaleString("en")}</p>
              {detail.snapshot.instruction && <div>Your request<div className="reading">{detail.snapshot.instruction}</div></div>}
              <div>Prompt<div className="reading">{detail.snapshot.body}</div></div>
              <button className="secondary" data-reader-action="another" disabled={!detail.record} onClick={() => compose(detail.record!)}>Create another note</button>
            </div>
          </details>
        </div>
        <NoteReader note={detail} />
      </>}
  </>;
}

function App() {
  const [route, setRoute] = useState<Route>({ page: "library" });
  const { page, document: detail } = route;
  const session = useRef<CollectionSession>(new Map()).current;
  const [summary, setSummary] = useState<WorkspaceSummary>({ courses: [], noteCourses: [], activeJobs: 0 });
  const [summaryError, setSummaryError] = useState(false);
  const [queueError, setQueueError] = useState("");
  const [version, setVersion] = useState(-1);
  const epoch = useRef(0);
  const current = useCallback(() => epoch.current, []);
  const refresh = useCallback(() => { setVersion(++epoch.current); }, []);
  const revision = { version, current };
  function rememberViewport() {
    const rows = document.querySelector<HTMLElement>(".collection-rows[data-collection-key]");
    if (!rows?.querySelector("[data-row-id]")) return;
    const bookmark = session.get(rows.dataset.collectionKey!);
    if (bookmark) bookmark.scroll = rows.scrollTop;
  }
  function previousRoute(): Route {
    rememberViewport();
    return { ...route, scroll: window.scrollY, readerFocus: (document.activeElement as HTMLElement | null)?.dataset.readerAction };
  }
  function openNote(id: string) { setRoute({ page: "notes", document: { kind: "note", id }, previous: previousRoute() }); }
  function openRecord(id: string) { setRoute({ page: "library", document: { kind: "transcript", id }, previous: previousRoute() }); }
  const [settingsTab, setSettingsTab] = useState("Appearance");
  function provider() { setSettingsTab("Provider"); navigate("settings"); }
  function compose(id?: string) {
    const previous = previousRoute();
    if (!id) previous.readerFocus = "new";
    setRoute({ page: "compose", origin: id, previous });
  }
  function back() {
    rememberViewport();
    setRoute(route.previous ?? { page: page === "compose" ? "notes" : page });
  }
  const [source, setSource] = useState<keyof typeof sources>("files");
  const [url, setUrl] = useState("");
  const [filters, setFilters] = useState<string[]>([]);
  const [order, setOrder] = useState(orders[0]);
  const [noteFilters, setNoteFilters] = useState<string[]>([]);
  const [noteOrder, setNoteOrder] = useState(orders[0]);
  const [activeOnly, setActiveOnly] = useState(false);
  const [recent, setRecent] = useState<string[]>(() => JSON.parse(localStorage.getItem("recent") ?? "[]"));
  const [expanded, setExpanded] = useState(true);
  const [model, setModel] = useState<string>();
  const [files, setFiles] = useState<string[]>([]);
  const [course, setCourse] = useState("");
  const [tags, setTags] = useState("");
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [combined, setCombined] = useState(false);
  const form = useNote(combined);
  function resetNote() { setCombined(false); form.change({ instruction: "" }); }
  const [retake, setRetake] = useState<Job>();
  const active = summary.activeJobs;
  const [recording, setRecording] = useState(false);
  const busy = Boolean(progress) || recording;
  async function stop(discard: boolean) {
    try {
      return await invoke<string | null>("stop_recording", { discard });
    } finally { setRecording(false); }
  }

  const browsingNotes = page === "notes" || page === "compose";
  const options = browsingNotes ? summary.noteCourses : summary.courses;
  const sidebarFilters = browsingNotes ? noteFilters : filters;
  const emptyNotes = noteFilters.length
    ? `No notes for ${noteFilters.join(" + ")}. Choose New note to start from a transcript.`
    : "Choose New note to start from a transcript.";
  const shortcuts = [...new Set([...recent.filter(c => options.includes(c)), ...options])].slice(0, 4);
  const codes = [...options].sort((a,b) => a.localeCompare(b, "en", {numeric: true}));

  function remember(code: string) {
    const next = [code, ...shortcuts.filter(c => c !== code)].slice(0, 4);
    setRecent(next);
    localStorage.setItem("recent", JSON.stringify(next));
  }
  function navigate(next: Page) {
    rememberViewport();
    setRoute({ page: next });
  }
  function filter(code: string, multiple = false) {
    const next = multiple ? toggleCourse(sidebarFilters, code) : code ? [code] : [];
    if (next.includes(code)) remember(code);
    if (browsingNotes) {
      setNoteFilters(next);
      if (page !== "notes" || detail) navigate("notes");
      return;
    }
    setFilters(next);
    if (next.length === 1 && !busy && !retake) setCourse(next[0]);
    if (!multiple) navigate("library");
  }

  useEffect(() => {
    let active = true;
    const events = listen("jobs-changed", refresh);
    const errors = listen<string>("queue-error", e => setQueueError(e.payload));
    void Promise.allSettled([events, errors]).then(() => { if (active) refresh(); });
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
      for (const event of [events, errors]) void event.then(stop => stop(), () => {});
    };
  }, [refresh]);
  useEffect(() => {
    if (version < 0) return;
    let active = true;
    invoke<WorkspaceSummary>("workspace_summary").then(value => {
      if (active && current() === version) { setSummary(value); setSummaryError(false); }
    }, () => {
      if (active && current() === version) setSummaryError(true);
    });
    return () => { active = false; };
  }, [current, version]);
  useLayoutEffect(() => { window.scrollTo(0, route.scroll ?? 0); }, [route]);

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
    if (source === "mic" && !recording) return "Start recording";
    if (combined || retake?.destination) return "Transcribe and create note →";
    if (recording) return "Stop and transcribe";
    if (busy) return "Processing…";
    return source === "files" && files.length > 1 ? "Create transcripts →" : "Create transcript →";
  }

  async function submit() {
    if (combined && !form.snapshot) return;
    const labels = tags.split(",").map(tag => tag.trim()).filter(Boolean);
    if (!course.trim() || !labels.length) {
      setError("Enter a course code and at least one tag.");
      return;
    }
    setError("");
    let inputs = source === "youtube" ? [url] : files;
    if (source === "mic") {
      setProgress(recording ? "Stopping recording…" : "Checking microphone…");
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
    if (!inputs.length) { setError("Select a file."); return; }
    setProgress("Adding to queue…");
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
      refresh();
    } catch (reason) { setError(String(reason)); }
    finally { setProgress(""); }
  }

  return <>
    <aside>
      <div className="brand"><Icon name="wave" />Gist</div>
      <button className="primary" aria-expanded={expanded && !detail && page === "library"} aria-controls="intake"
        onClick={() => { navigate("library"); setExpanded(!expanded || !!detail || page !== "library"); }}>
        <Icon name="plus" />New transcript
      </button>
      <button className="nav" aria-current={page === "library" && "page"} onClick={() => navigate("library")}>
        <Icon name="transcripts" />Transcripts
      </button>
      {recording && <button className="nav" onClick={() => { navigate("library"); setExpanded(true); }}>● Recording</button>}
      <button className="nav" aria-current={["notes","compose"].includes(page) && "page"} onClick={() => navigate("notes")}><Icon name="notes" />Notes</button>
      <button className="nav" aria-current={page === "processing" && "page"} onClick={() => navigate("processing")}>
        <Icon name="wave" />Processing{active > 0 && <span className="badge">{active}</span>}
      </button>
      <button className="nav" aria-current={page === "downloads" && "page"} onClick={() => navigate("downloads")}>
        <Icon name="youtube" />YouTube</button>
      <hr />
      <Picker label="All courses" title={"All courses · " + codes.length} options={codes}
        selected={sidebarFilters} choose={filter} search clearable={browsingNotes} />
      <p>Recent courses</p>
      {shortcuts.map(c => <button key={c} className="nav shortcut" aria-pressed={sidebarFilters.includes(c)}
        onClick={() => filter(c)}><span>{c}</span>{browsingNotes && sidebarFilters.includes(c) && <b aria-hidden="true">✓</b>}</button>)}
      <hr />
      <button className="nav" aria-current={page === "settings" && "page"} onClick={() => navigate("settings")}>Settings</button>
      {queueError && <p role="alert">{queueError}</p>}
      {summaryError && <p role="alert">Could not refresh courses or active jobs. <button onClick={refresh}>Retry</button></p>}
    </aside>
    <main id="library" className={detail?.kind === "note" ? "fixed-main note-main" : !detail && ["library", "notes", "processing", "compose"].includes(page) ? "fixed-main" : undefined}>
      <div hidden={page !== "settings"}><Settings tab={settingsTab} setTab={setSettingsTab} visible={page === "settings"}
        setup={() => { navigate("library"); setExpanded(true); }} /></div>
      <div hidden={page !== "downloads"}><Downloads /></div>
      {page === "processing" && <Processing session={session} revision={revision} activeOnly={activeOnly} setActiveOnly={setActiveOnly}
        activeCount={active} openNote={openNote} settings={provider} compose={compose} model={model} busy={busy} refresh={refresh}
        open={openRecord}
        setup={() => { navigate("library"); setExpanded(true); }}
        record={job => {
          resetNote(); setRetake(job); setCourse(job.course); setTags(job.tags.join(", "));
          setSource("mic"); setError(""); setExpanded(true); navigate("library");
        }} />}
      {detail && <DocumentReader key={detail.kind + ":" + detail.id} route={route} revision={revision}
        session={session} back={back} compose={compose} openRecord={openRecord} openNote={openNote} />}
      {page === "notes" && !detail && <div className="collection-page">
        <header><h1>Notes</h1><button className="primary" autoFocus={route.readerFocus === "new"} onClick={() => compose()}>
          <Icon name="plus" />New note
        </button></header>
        <Collection<NoteSummary> label="Notes"
          empty={emptyNotes} noMatches={emptyNotes}
          scope={{ kind: "notes", courses: [...noteFilters].sort(), order: noteOrder === orders[1] ? "oldest" : "newest" }}
          revision={revision} session={session} controls={<>
            <Picker label="Course" title={noteFilters.join(" + ") || "All courses"} options={codes}
              selected={noteFilters} search multiple choose={c => filter(c, true)} />
            <Picker label="Sort by" title={noteOrder} options={orders} selected={[noteOrder]} choose={setNoteOrder} />
          </>} render={notes => <NoteTable notes={notes} open={openNote} icon={<Icon name="notes" />} />} />
      </div>}
      {page === "compose" && <Composer initial={route.origin} back={back} initialCourses={noteFilters} codes={codes}
        backLabel={routeLabel(route.previous, "Notes")}
        revision={revision} settings={provider} submitted={() => { navigate("processing"); refresh(); }} />}
      <div className="collection-page" hidden={!!detail || page !== "library"}>
        <h1>Transcripts</h1>
        <section id="intake" hidden={!expanded} aria-labelledby="intake-title">
          <header>
            <h2 id="intake-title">New transcript</h2>
            <button aria-label="Collapse" onClick={() => setExpanded(false)}><Icon name="close" /></button>
          </header>
          <div className="intake-scroll" tabIndex={0} role="region" aria-label="Intake form">
          <div className="inline-grid">
            <div className="stack">
              <div className="sources">
                {(Object.keys(sources) as (keyof typeof sources)[]).map(key =>
                  <button key={key} aria-pressed={source === key} disabled={busy}
                    onClick={() => { resetNote(); setSource(key); setRetake(undefined); setError(""); }}>
                    <Icon name={key} />{sources[key]}</button>)}
              </div>
              {source === "youtube" && <label>YouTube video link
                <input disabled={busy} value={url} onChange={e => setUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" />
              </label>}
              {retake && <p>Record again · {retake.course}{retake.destination && " · Text will be sent to " + retake.destination}</p>}
              {source === "mic" && <div className="drop capture"><Icon name="mic" />
                {recording ? <>Recording
                  <button disabled={!!progress} onClick={() => void stop(true).then(() => { resetNote(); setRetake(undefined); }).catch(e => setError(String(e)))}>Cancel recording</button>
                </> : "Microphone recording"}</div>}
              {source === "files" && <>
              <button className="drop" disabled={busy} onClick={() => void add()}>
                <Icon name="upload" /><strong>Select or drop files</strong>
                <span>MP4, M4A, MP3, MOV, OGG, WAV · up to 20 GiB</span>
              </button>
              {files.map(file => <div className="file" key={file}>{filename(file)}
                <button aria-label="Remove file" disabled={busy}
                  onClick={() => { setFiles(files.filter(f => f !== file)); setError(""); }}>
                  <Icon name="close" />
                </button>
              </div>)}
              </>}
            </div>
            <form id="transcript-form" className="stack" onSubmit={event => { event.preventDefault(); void submit(); }}>
              <div className="metadata">
                <div className="code">Course code
                  <Picker label="Course code" title={course || "Select"} options={codes}
                    disabled={busy || !!retake} selected={[course]} search create choose={setCourse} />
                </div>
                <label>Tags<input disabled={busy || !!retake} placeholder="lecture, notes"
                  value={tags} onChange={event => setTags(event.target.value)} /></label>
              </div>
              {!retake && <label className="toggle"><input type="checkbox" checked={combined} disabled={!!progress}
                onChange={e => e.target.checked ? setCombined(true) : resetNote()} />Create a note after transcription</label>}
              {combined && <NoteFields form={form} settings={provider} />}
            </form>
          </div>
          <ModelSetup onReady={setModel} busy={busy} />
          </div>
          <div className="intake-actions">
            <button type="submit" form="transcript-form" className="primary" disabled={!model || !!progress || (combined && !form.snapshot)}>
              {submitLabel()}
            </button>
          </div>
        </section>
        {!detail && page === "library" && <Collection<RecordSummary> label="Transcripts" empty="No transcripts yet"
          revision={revision} session={session}
          scope={{ kind: "transcripts", courses: [...filters].sort(), order: order === orders[1] ? "oldest" : "newest" }}
          controls={<>
          <Picker label="Course" title={filters.length > 1 ? "Courses selected · " + filters.length : filters[0] || "All courses"}
            options={codes} selected={filters} search multiple choose={c => filter(c, true)} />
          <Picker label="Sort by" title={order} options={orders} selected={[order]}
            choose={setOrder} />
          {progress && <p role="status">{progress}</p>}
          {error && <p role="alert">{error}</p>}
          </>} render={rows =>
        <table aria-label="Library">
          <thead><tr>
            <th>Title</th><th>Course</th><th>Section</th><th>Order</th><th>Created</th>
          </tr></thead>
          <tbody>
            {rows.map(row => <tr key={row.id} data-row-id={row.id}>
              <td><button className="row-link" data-row-action={"transcript:" + row.id} onClick={() => { remember(row.course); openRecord(row.id); }}>
                <Icon name="library" />{row.name}</button></td>
              <td className="course-cell"><span className="badge" title={row.course}>{row.course}</span></td><td>—</td><td>—</td>
              <td>{new Date(row.created * 1000).toLocaleDateString("en")}</td>
            </tr>)}
          </tbody>
        </table>} />}
      </div>
    </main>
  </>;
}

export default App;
