import { Prompts } from "./Prompts";
import { Provider } from "./Provider";
import { useLayoutEffect, useState } from "react";
import { Picker } from "./Picker";

const themes = ["Тёмно-синяя", "Графит", "Слива"];
const palette = [
  ["Синий", "#99bcff", "#2e60be", "#1d3459"],
  ["Лавандовый", "#c8b3ff", "#7043be", "#392855"],
  ["Розовый", "#f4afce", "#9d3e6e", "#4d263e"],
  ["Янтарный", "#ffca91", "#93520f", "#4b321f"],
];

export function Settings({ visible, setup, tab, setTab }: { tab: string; setTab: (name: string) => void; visible: boolean; setup: () => void }) {
  const [theme, setTheme] = useState(() => themes.find(t => t === localStorage.getItem("theme")) ?? themes[0]);
  const [accent, setAccent] = useState(() => palette.find(p => p[0] === localStorage.getItem("accent")) ?? palette[0]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    ["--accent", "--action", "--selected"].forEach((key, i) => root.style.setProperty(key, accent[i + 1]));
    localStorage.setItem("theme", theme);
    localStorage.setItem("accent", accent[0]);
  }, [theme, accent]);

  return <>
    <h1>Настройки</h1>
    <div className="sources settings-tabs">
      {["Внешний вид", "Распознавание", "Провайдер", "Промпты"].map(name =>
        <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>{name}</button>)}
    </div>
    {visible && tab === "Промпты" && <Prompts />}
    {visible && tab === "Провайдер" && <Provider />}
    {tab === "Распознавание" && <section className="stack">
      <h2>Whisper на Mac</h2>
      <p>Модель можно скачать и выбрать под формой новой транскрипции. Язык определяется автоматически.</p>
      <div className="actions"><button className="secondary" onClick={setup}>К выбору модели</button></div>
    </section>}
    {tab === "Внешний вид" && <section className="stack">
      <p>Тема</p>
      <Picker label="Тема" title={theme} options={themes} selected={[theme]} choose={setTheme} />
      <p>Цвет акцента</p>
      <div className="palette">
        {palette.map(p => <button aria-label={p[0]} key={p[0]} aria-pressed={p === accent} onClick={() => setAccent(p)}>
          <i style={{ background: p[1] }} />{p[0]}{p === accent && " ✓"}
        </button>)}
      </div>
    </section>}
  </>;
}
