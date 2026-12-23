import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";
import { Picker } from "./Picker";

export type Profile = {
  providers: string[];
  name: string;
  model: string;
  output_limit: number;
  url: string;
  configured: boolean;
  active: boolean;
};

export function Provider() {
  const [profile, setProfile] = useState<Profile>();
  const [model, setModel] = useState("");
  const [outputLimit, setOutputLimit] = useState("");
  const limit = Number(outputLimit);
  const validLimit = Number.isInteger(limit) && limit >= 1 && limit <= 4294967295;
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [removing, setRemoving] = useState(false);
  const [hasInput, setHasInput] = useState(false);
  const [catalog, setCatalog] = useState<string[]>([]);
  const ready = profile?.active && profile.configured && model === profile.model &&
    url === profile.url && limit === profile.output_limit && !hasInput && !busy && !removing;
  const key = useRef<HTMLInputElement>(null);

  function reset() {
    setMessage("");
    setError("");
    setRemoving(false);
  }
  function display(next: Profile) {
    setCatalog([]);
    setHasInput(false);
    setProfile(next);
    setModel(next.model);
    setOutputLimit(String(next.output_limit));
    setUrl(next.url);
  }
  async function run(status: string, action: () => Promise<void>) {
    reset();
    setBusy(status);
    try { await action(); }
    catch (reason) { setError(String(reason)); }
    finally { setBusy(""); }
  }
  function load(name?: string) {
    if (key.current) key.current.value = "";
    setHasInput(false); setCatalog([]);
    void run("Opening profile…", async () => display(await invoke<Profile>("profile", { name })));
  }
  useEffect(() => { load(); }, []);

  function save() {
    if (!profile || !key.current || !validLimit) return;
    const edit = { name: profile.name, model, url, output_limit: limit, key: key.current.value };
    key.current.value = "";
    setHasInput(false); setCatalog([]);
    void run("Saving…", async () => {
      const result = invoke<Profile>("save_profile", { edit });
      edit.key = "";
      display(await result);
      setMessage("Profile saved");
    });
  }

  function check() {
    if (!ready) return;
    setCatalog([]);
    void run("Fetching models…", async () => {
      const models = await invoke<string[]>("check_connection", { name: profile.name, model });
      setCatalog(models);
      setMessage(models.includes(model) ? "The model is in the catalog. Test the model separately to verify generation access." :
        "Catalog loaded. Check the model ID or choose another model from the list.");
    });
  }

  function test() {
    if (!ready) return;
    void run("Testing model…", async () => {
      await invoke("test_model", { name: profile.name, model });
      setMessage("Response received · " + profile.name + " · " + model);
    });
  }

  return <section className="stack settings">
    {profile && <>
      <div className="settings-grid">
        <div className="code">Cloud provider
          <Picker label="Cloud provider" options={profile.providers} selected={[profile.name]}
            title={profile.name} choose={load} disabled={!!busy} />
        </div>
        <label>Model ID<input disabled={!!busy} value={model} autoCapitalize="off" spellCheck={false}
          onChange={e => { reset(); setModel(e.target.value); }} /></label>
      </div>
      <label>Maximum output tokens<input type="number" min={1} max={4294967295} step={1} disabled={!!busy}
        value={outputLimit} onChange={e => { reset(); setOutputLimit(e.target.value); }} /></label>
      <p>Use a limit supported by your model. Reasoning tokens may count toward this budget.</p>
      <label>API base URL<input type="url" disabled={!!busy} value={url} spellCheck={false}
        onChange={e => { reset(); setUrl(e.target.value); }} /></label>
      <p>Allowed endpoint {profile.url}. {profile.active ? "Profile selected." : "Save the profile to select it."}</p>
      <div className="keyline">
        <label>API key · {profile.name}
          <input ref={key} type="password" autoComplete="off" disabled={!!busy || removing}
            placeholder={profile.configured ? "•••••••• · Enter a new key to replace it" : "Enter an API key"}
            onInput={e => { reset(); setCatalog([]); setHasInput(!!e.currentTarget.value); }} />
        </label>
        {profile.configured && (removing ? <div className="actions">
          <button onClick={() => setRemoving(false)}>Cancel</button>
          <button className="secondary danger" onClick={() => void run("Removing…", async () => {
            await invoke("remove_key", { name: profile.name });
            setProfile({ ...profile, configured: false });
            setMessage("Key removed");
          })}>Remove from Keychain</button>
        </div> : <button className="secondary" disabled={!!busy} onClick={() => {
          if (key.current) key.current.value = "";
          reset(); setHasInput(false); setCatalog([]); setRemoving(true);
        }}>Remove key</button>)}
      </div>
      <p>macOS Keychain stores a separate API key for each provider.</p>
      <div className="actions">
        <button className="primary" disabled={!!busy || removing || !validLimit} onClick={save}>Save profile</button>
        <button className="secondary" disabled={!ready} onClick={check}>Check connection</button>
      </div>
      <p>This check fetches the model list. Recordings and prompts stay on your Mac.</p>
    </>}
    <p role="status">{busy || message}</p>
    {error && <p role="alert">{error}</p>}
    {catalog.length > 0 && <>
      <Picker label="Provider models" title={"Select model · " + catalog.length} options={catalog}
        selected={[model]} search placeholder="Search by model ID" disabled={!!busy}
        choose={id => { reset(); setModel(id); setMessage("Save the profile with the selected model."); }} />
      <p>The model test sends ‘Reply with only the word OK.’ and ‘OK’. The provider may charge for this request.</p>
      <div className="actions">
        <button className="secondary" disabled={!ready} onClick={test}>Test model</button>
      </div>
    </>}
    {!profile && error && <button className="secondary" onClick={() => load()}>Retry</button>}
  </section>;
}
