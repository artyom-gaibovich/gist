import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";
import { Picker } from "./Picker";

export type Profile = {
  providers: string[];
  name: string;
  model: string;
  url: string;
  configured: boolean;
  active: boolean;
};

export function Provider() {
  const [profile, setProfile] = useState<Profile>();
  const [model, setModel] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [removing, setRemoving] = useState(false);
  const [hasInput, setHasInput] = useState(false);
  const [catalog, setCatalog] = useState<string[]>([]);
  const ready = profile?.active && profile.configured && model === profile.model &&
    url === profile.url && !hasInput && !busy && !removing;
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
    void run("Открываем профиль…", async () => display(await invoke<Profile>("profile", { name })));
  }
  useEffect(() => { load(); }, []);

  function save() {
    if (!profile || !key.current) return;
    const edit = { name: profile.name, model, url, key: key.current.value };
    key.current.value = "";
    setHasInput(false); setCatalog([]);
    void run("Сохраняем…", async () => {
      const result = invoke<Profile>("save_profile", { edit });
      edit.key = "";
      display(await result);
      setMessage("Профиль сохранён");
    });
  }

  function check() {
    if (!ready) return;
    setCatalog([]);
    void run("Запрашиваем список моделей…", async () => {
      const models = await invoke<string[]>("check_connection", { name: profile.name, model });
      setCatalog(models);
      setMessage(models.includes(model) ? "Модель есть в каталоге. Доступ к генерации проверяется отдельно." :
        "Каталог получен. ID нет в списке. Проверьте модель или выберите другую.");
    });
  }

  function test() {
    if (!ready) return;
    void run("Проверяем ответ модели…", async () => {
      await invoke("test_model", { name: profile.name, model });
      setMessage("Получен ответ · " + profile.name + " · " + model);
    });
  }

  return <section className="stack settings">
    {profile && <>
      <div className="settings-grid">
        <div className="code">Облачный провайдер
          <Picker label="Облачный провайдер" options={profile.providers} selected={[profile.name]}
            title={profile.name} choose={load} disabled={!!busy} />
        </div>
        <label>ID модели<input disabled={!!busy} value={model} autoCapitalize="off" spellCheck={false}
          onChange={e => { reset(); setModel(e.target.value); }} /></label>
      </div>
      <label>Базовый URL API<input type="url" disabled={!!busy} value={url} spellCheck={false}
        onChange={e => { reset(); setUrl(e.target.value); }} /></label>
      <p>Разрешён адрес {profile.url}. {profile.active ? "Профиль выбран." : "Сохраните профиль, чтобы выбрать его."}</p>
      <div className="keyline">
        <label>Ключ API · {profile.name}
          <input ref={key} type="password" autoComplete="off" disabled={!!busy || removing}
            placeholder={profile.configured ? "•••••••• · Введите новый для замены" : "Введите ключ API"}
            onInput={e => { reset(); setCatalog([]); setHasInput(!!e.currentTarget.value); }} />
        </label>
        {profile.configured && (removing ? <div className="actions">
          <button onClick={() => setRemoving(false)}>Отмена</button>
          <button className="secondary danger" onClick={() => void run("Удаляем…", async () => {
            await invoke("remove_key", { name: profile.name });
            setProfile({ ...profile, configured: false });
            setMessage("Ключ удалён");
          })}>Удалить из Связки ключей</button>
        </div> : <button className="secondary" disabled={!!busy} onClick={() => {
          if (key.current) key.current.value = "";
          reset(); setHasInput(false); setCatalog([]); setRemoving(true);
        }}>Удалить ключ</button>)}
      </div>
      <p>Ключ хранится в Связке ключей macOS. При смене провайдера ключи остаются раздельными.</p>
      <div className="actions">
        <button className="primary" disabled={!!busy || removing} onClick={save}>Сохранить профиль</button>
        <button className="secondary" disabled={!ready} onClick={check}>Проверить подключение</button>
      </div>
      <p>Проверка запросит только список моделей. Записи и промпты останутся на Mac.</p>
    </>}
    <p role="status">{busy || message}</p>
    {error && <p role="alert">{error}</p>}
    {catalog.length > 0 && <>
      <Picker label="Модели провайдера" title={"Выбрать модель · " + catalog.length} options={catalog}
        selected={[model]} search placeholder="Поиск по ID модели" disabled={!!busy}
        choose={id => { reset(); setModel(id); setMessage("Сохраните профиль с выбранной моделью."); }} />
      <p>Тест модели отправит «Ответь одним словом OK.» и «OK». Провайдер может списать плату за запрос.</p>
      <div className="actions">
        <button className="secondary" disabled={!ready} onClick={test}>Отправить тест модели</button>
      </div>
    </>}
    {!profile && error && <button className="secondary" onClick={() => load()}>Повторить</button>}
  </section>;
}
