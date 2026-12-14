import { Prompts } from "./Prompts";
import { Provider } from "./Provider";
import { useLayoutEffect, useState } from "react";
import { Picker } from "./Picker";

const themes = ["Midnight", "Graphite", "Plum"];
const palette = [
  ["Blue", "#99bcff", "#2e60be", "#1d3459"],
  ["Lavender", "#c8b3ff", "#7043be", "#392855"],
  ["Pink", "#f4afce", "#9d3e6e", "#4d263e"],
  ["Amber", "#ffca91", "#93520f", "#4b321f"],
];

// Map labels stored by earlier versions to the current English labels.
const legacyThemes = ["Тёмно-синяя", "Графит", "Слива"];
const legacyAccents = ["Синий", "Лавандовый", "Розовый", "Янтарный"];

export function Settings({ visible, setup, tab, setTab }: { tab: string; setTab: (name: string) => void; visible: boolean; setup: () => void }) {
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem("theme");
    return themes.find((label, index) => saved === label || saved === legacyThemes[index]) ?? themes[0];
  });
  const [accent, setAccent] = useState(() => {
    const saved = localStorage.getItem("accent");
    return palette.find(([label], index) => saved === label || saved === legacyAccents[index]) ?? palette[0];
  });

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    ["--accent", "--action", "--selected"].forEach((key, i) => root.style.setProperty(key, accent[i + 1]));
    localStorage.setItem("theme", theme);
    localStorage.setItem("accent", accent[0]);
  }, [theme, accent]);

  return <>
    <h1>Settings</h1>
    <div className="sources settings-tabs">
      {["Appearance", "Transcription", "Provider", "Prompts"].map(name =>
        <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>{name}</button>)}
    </div>
    {visible && tab === "Prompts" && <Prompts />}
    {visible && tab === "Provider" && <Provider />}
    {tab === "Transcription" && <section className="stack">
      <h2>Whisper on your Mac</h2>
      <p>Download and select a model under the new transcript form. Whisper detects the language automatically.</p>
      <div className="actions"><button className="secondary" onClick={setup}>Choose a model</button></div>
    </section>}
    {tab === "Appearance" && <section className="stack">
      <p>Theme</p>
      <Picker label="Theme" title={theme} options={themes} selected={[theme]} choose={setTheme} />
      <p>Accent color</p>
      <div className="palette">
        {palette.map(p => <button aria-label={p[0]} key={p[0]} aria-pressed={p === accent} onClick={() => setAccent(p)}>
          <i style={{ background: p[1] }} />{p[0]}{p === accent && " ✓"}
        </button>)}
      </div>
    </section>}
  </>;
}
