import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Picker } from "./Picker";

const qualities = ["Лучшее", "1080p", "720p", "480p", "360p"];

export function Downloads() {
  const [audio, setAudio] = useState(true);
  const [quality, setQuality] = useState(qualities[0]);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [path, setPath] = useState("");
  async function save() {
    setError("");
    setPath("");
    setBusy(true);
    try {
      const height = audio ? null : parseInt(quality) || 0;
      const file = await invoke<string | null>("download_video", { url, height });
      if (file) setPath(file);
    } catch (reason) { setError(String(reason)); }
    finally { setBusy(false); }
  }
  return <>
    <h1>Скачать с YouTube</h1>
    <section className="stack">
      <div className="sources">
        <button disabled={busy} aria-pressed={audio} onClick={() => setAudio(true)}>Аудио MP3</button>
        <button disabled={busy} aria-pressed={!audio} onClick={() => setAudio(false)}>Видео</button>
      </div>
      <label>Ссылка на одно видео YouTube
        <input disabled={busy} placeholder="https://www.youtube.com/…" value={url} onChange={e => setUrl(e.target.value)} />
      </label>
      {!audio && <><p>Качество</p>
        <Picker label="Качество" disabled={busy} options={qualities} selected={[quality]} title={quality} choose={setQuality} />
      </>}
      <button className="primary" disabled={busy} onClick={save}>{audio ? "Скачать аудио" : "Скачать видео"}</button>
      {busy && <p role="status">Сохраняем на Mac…</p>}
      {path && <p role="status">Файл сохранён · {path}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  </>;
}
