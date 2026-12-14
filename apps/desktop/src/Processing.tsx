import { invoke } from "@tauri-apps/api/core";
import { useState } from "react";

const states = {
  queued: "Queued", running: "In progress", interrupted: "Interrupted",
  failed: "Failed", complete: "Done",
};
const stages = { retrieve: "Fetching video", prepare: "Preparing", recognize: "Transcription", generate: "Generating note" };

export type Job = {
  id: string;
  name: string;
  course: string;
  tags: string[];
  status: keyof typeof states;
  stage: keyof typeof stages;
  model: string;
  attempt: number;
  kind: "file" | "mic" | "youtube";
  error?: string;
  missing: boolean;
  record?: string;
  standalone: boolean;
  destination?: string;
  created: number;
};

type Props = {
  jobs: Job[];
  settings: () => void;
  compose: (id: string) => void;
  openNote: (id: string) => void;
  model?: string;
  open: (id: string) => void;
  record: (job: Job) => void;
  setup: () => void;
  busy: boolean;
  refresh: () => Promise<void>;
};

export function Processing({ settings, compose, openNote, jobs, model, open, record, setup, busy, refresh }: Props) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function retry(job: Job, replace = false) {
    setPending(true);
    setError("");
    try {
      if (job.stage === "generate") {
        await invoke("retry_note", { id: job.id, attempt: job.attempt });
        return;
      }
      if (replace && job.destination && !confirm("The new transcript will be sent to " + job.destination + ". Continue?")) return;
      let replacement = null;
      if (replace) {
        const paths = await invoke<string[]>("pick_files");
        if (!paths.length) return;
        if (paths.length > 1) throw new Error("Select one file for this job.");
        replacement = { file: paths[0] };
      }
      await invoke("retry_job", { id: job.id, attempt: job.attempt, replacement, model });
    } catch (reason) { setError(String(reason)); }
    finally { setPending(false); await refresh(); }
  }

  return <>
    <h1>Processing</h1>
    {error && <p role="alert">{error}</p>}
    {!jobs.length && <p>No jobs yet</p>}
    {jobs.map(job => {
      const generating = job.stage === "generate";
      const steps: Job["stage"][] = [];
      if (!job.standalone) {
        if (job.kind === "youtube" || job.stage === "retrieve") steps.push("retrieve");
        steps.push("prepare", "recognize");
      }
      if (job.destination) steps.push("generate");
      const failed = job.status === "failed" || job.status === "interrupted";
      return <section className="job stack" key={job.id}>
        <header><strong>{job.name}</strong><span className="badge">{states[job.status]}</span></header>
        <p>{job.course}{!job.standalone && " · Whisper " + job.model}{job.destination && " · " + job.destination} · {new Date(job.created * 1000).toLocaleString("en")}</p>
        <div className="steps">{steps.map((step, index) => {
          const done = job.status === "complete" || index < steps.indexOf(job.stage);
          return <span key={step} aria-current={job.stage === step && !done ? "step" : undefined}>
            {stages[step]} · {done ? "Done" : step === job.stage ? states[job.status] : "Waiting"}
          </span>;
        })}</div>
        {job.error && <p role="alert">{job.error}</p>}
        {job.record && <button className="back" onClick={() => open(job.record!)}>Open transcript →</button>}
        {generating && job.status === "complete" && <button className="primary" onClick={() => openNote(job.id)}>Open note →</button>}
        {generating && !job.record && <p>Source unavailable</p>}
        {failed && generating && job.record && <>
          <p>The provider may have processed this request. A retry may incur a separate charge. It uses the saved text and original settings. To use a different model, update the profile and create a new note.</p>
          <div className="actions">
            <button className="primary" disabled={pending} onClick={() => retry(job)}>Retry generation</button>
            <button className="secondary" onClick={settings}>Provider settings</button>
            <button className="secondary" onClick={() => compose(job.record!)}>New note</button>
          </div>
        </>}
        {failed && !generating && job.missing && <p>{job.kind === "mic"
          ? "Record the audio again to retry." : "Source file unavailable. Select it again."}</p>}
        {failed && !generating && <div className="actions">
          {!model ? <button className="secondary" onClick={setup}>Select model</button> : <>
            {!job.missing && <button className="secondary" disabled={pending} onClick={() => retry(job)}>Retry · {model}</button>}
            {job.kind === "file" && <button className="secondary" disabled={pending} onClick={() => retry(job, true)}>
              {job.missing ? "Select file again" : "Replace file"}</button>}
            {job.kind === "mic" && <button className="secondary" disabled={busy} onClick={() => record(job)}>Record again</button>}
          </>}
        </div>}
      </section>;
    })}
  </>;
}
