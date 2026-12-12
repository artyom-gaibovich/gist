import { useState } from "react";
import "./App.css";

const paths = {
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

function App() {
  const [expanded, setExpanded] = useState(true);

  return (
    <>
      <aside>
        <div className="brand"><Icon name="wave" />ReelText</div>
        <button className="primary" aria-expanded={expanded} aria-controls="intake"
          onClick={() => setExpanded(!expanded)}>
          <Icon name="plus" />Новая транскрипция
        </button>
        <a href="#library" aria-current="page"><Icon name="library" />Транскрипции</a>
      </aside>
      <main id="library">
        <h1>Транскрипции</h1>
        <section id="intake" hidden={!expanded} aria-labelledby="intake-title">
          <header>
            <h2 id="intake-title">Новая транскрипция</h2>
            <button aria-label="Свернуть" onClick={() => setExpanded(false)}>
              <Icon name="close" />
            </button>
          </header>
          <div className="sources">
            <button disabled><Icon name="files" />Файлы</button>
            <button disabled><Icon name="mic" />Микрофон</button>
            <button disabled><Icon name="youtube" />YouTube</button>
          </div>
          <p>В этой сборке распознавание ещё недоступно.</p>
        </section>
        <table aria-label="Библиотека">
          <thead>
            <tr>
              <th>Название</th><th>Курс</th><th>Раздел</th><th>Порядок</th><th>Создано</th>
            </tr>
          </thead>
          <tbody>
            <tr><td colSpan={5}>Пока нет транскрипций</td></tr>
          </tbody>
        </table>
      </main>
    </>
  );
}

export default App;
