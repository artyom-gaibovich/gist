import { Picker } from "./Picker";
import { useEffect, useState } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";

const models = {
  small: "small · 488 МБ",
  medium: "medium · 1,53 ГБ",
  "large-v3-turbo": "large-v3-turbo · 1,62 ГБ",
  "large-v3": "large-v3 · 3,10 ГБ",
};
type Model = keyof typeof models;
type Status = "checking" | "ready" | "missing" | "corrupt";

function preference(): Model {
  const saved = localStorage.getItem("whisper");
  return (Object.keys(models) as Model[]).find(key => key === saved) ?? "small";
}

export function ModelSetup({ onReady, busy }: {
  onReady: (model: Model | undefined) => void;
  busy: boolean;
}) {
  const [model, setModel] = useState(preference);
  const [status, setStatus] = useState<Status>("checking");
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    invoke<Status>("model_status", { model }).then(value => {
      if (current) setStatus(value);
    }).catch(() => { if (current) setStatus("corrupt"); });
    return () => { current = false; };
  }, [model]);

  useEffect(() => {
    if (status === "ready") {
      localStorage.setItem("whisper", model);
      onReady(model);
    }
  }, [status, model, onReady]);

  async function install() {
    setError("");
    setProgress(0);
    const channel = new Channel<number>();
    channel.onmessage = setProgress;
    try {
      await invoke("install_model", { model, progress: channel });
      setStatus("ready");
    } catch (reason) {
      setError(String(reason));
    } finally {
      setProgress(undefined);
    }
  }

  return <div className="model">
    <Picker label="Модель распознавания" title={"Whisper " + models[model]}
      options={Object.values(models)} selected={[models[model]]}
      disabled={busy || progress !== undefined} choose={label => {
        const next = (Object.keys(models) as Model[]).find(key => models[key] === label);
        if (!next || next === model) return;
        onReady(undefined);
        setError("");
        setStatus("checking");
        setModel(next);
      }} />
    <div role="status">
      {status === "checking" ? "Проверяем модель…" :
       status === "ready" ? "Работает офлайн · Язык определяется автоматически" :
       progress !== undefined ? <>
         <progress value={progress} max={100} />
         {progress === 100 ? "Проверяем модель…" : `Загрузка · ${progress}%`}
       </> : <>
         <p>{status === "corrupt" ? "Файл повреждён. Скачайте модель заново." :
           "Скачайте модель один раз. Записи останутся на Mac."}</p>
         {error && <p role="alert">{error}</p>}
       </>}
    </div>
    {progress === undefined && (status === "missing" || status === "corrupt") &&
      <button className="secondary" type="button" onClick={install}>
        {error ? "Повторить" : "Скачать модель"}
      </button>}
  </div>;
}
