const main = document.querySelector("#main");
const sidebar = document.querySelector("#sidebar");
const scenarioInput = document.querySelector("#scenario");
const announcement = document.querySelector("#announcement");
const jump = document.querySelector("#jump-dialog");
const removeDialog = document.querySelector("#remove-dialog");
const number = new Intl.NumberFormat("en-US");
const date = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const headings = { transcripts: "Transcripts", notes: "Notes", jobs: "Processing", trash: "Trash", linked: "Notes for this transcript" };
const sizes = { transcripts: 25, notes: 10, jobs: 25, trash: 25, linked: 5 };
let savedSizes = { ...sizes };
let data;
let view;
let history = [];
let pages;
let variant = "full";
let expanded;
let intake;
let nextFailure;
let removeTarget;
let added;

const escape = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);
const identity = row => row.kind + ":" + row.id;
const activeJobs = () => data.jobs.filter(job => ["Queued", "Running"].includes(job.status)).length;
const isFuture = () => ["search", "trash"].includes(scenarioInput.value);
const isSelectionEnabled = pane => isFuture() && ["transcripts", "trash"].includes(pane.section);
const getRecord = id => data.transcripts.find(row => row.id === id);
const getNote = id => data.notes.find(row => row.id === id);
const paneKey = route => route.item?.kind === "transcript" ? "linked:" + route.item.id : route.section;

function getPane(route = view) {
  if (route.composer || (route.item && route.item.kind !== "transcript")) return null;
  const key = paneKey(route);
  if (!pages.has(key)) {
    const section = route.item ? "linked" : route.section;
    pages.set(key, {
      section, parent: route.item?.id,
      size: savedSizes[section], course: "", order: "newest", query: "", selected: new Set(),
      result: null, target: 1, generation: 0, pending: false, error: false, scroll: 0, focus: "",
    });
  }
  return pages.get(key);
}

function reset({ restart = false } = {}) {
  if (!restart) {
    savedSizes = { ...sizes };
    data = fixture(scenarioInput.value);
    added = 0;
  }
  pages = new Map();
  history = [];
  view = { section: scenarioInput.value === "trash" ? "trash" : "transcripts" };
  expanded = true;
  intake = { source: "files", files: ["seminar-dec-12.m4a"], course: courseCodes[0], tags: "seminar, methods", url: "", recording: false, status: "" };
  nextFailure = !restart && scenarioInput.value === "failure";
  requestPage(getPane(), 1);
}

function collection(pane) {
  if (pane.section === "linked") return data.notes.filter(row => row.sourceId === pane.parent);
  return data[pane.section];
}

function matched(pane) {
  const term = pane.query.trim().toLowerCase();
  let rows = collection(pane).filter(row => {
    if (pane.section === "jobs" && pane.course === "active") return ["Queued", "Running"].includes(row.status);
    if (pane.course && row.course !== pane.course) return false;
    return !term || (row.title + " " + row.course).toLowerCase().includes(term);
  });
  if (pane.order === "oldest") rows.reverse();
  return rows;
}

function pageResult(matches, target, size, total) {
  const pageCount = Math.ceil(matches.length / size);
  const page = pageCount ? Math.min(target, pageCount) : null;
  const start = page ? (page - 1) * size : 0;
  return { page, pageCount, start, size, total, matching: matches.length, rows: matches.slice(start, start + size) };
}

function rememberView() {
  const pane = getPane();
  const rows = main.querySelector(".page-pane .rows");
  if (pane && rows) pane.scroll = rows.scrollTop;
  if (pane && main.contains(document.activeElement) && document.activeElement.dataset.rowAction) {
    pane.focus = document.activeElement.dataset.focus;
  }
  const reader = main.querySelector(".reader");
  if (reader) view.scroll = reader.scrollTop;
}

function firstVisible() {
  const rows = main.querySelector(".page-pane .rows");
  if (!rows) return null;
  const edge = rows.querySelector("thead")?.getBoundingClientRect().bottom ?? rows.getBoundingClientRect().top;
  const row = [...rows.querySelectorAll("[data-row]")].find(element => element.getBoundingClientRect().bottom > edge + 1);
  if (!row) return null;
  return { id: row.dataset.row, offset: row.getBoundingClientRect().top - edge };
}

function requestPage(pane, target, { preserve = false, focus, anchor, fromTop = false } = {}) {
  pane.target = target;
  pane.pending = true;
  pane.error = false;
  const generation = ++pane.generation;
  const fail = nextFailure;
  nextFailure = false;
  let matches = matched(pane);
  const race = scenarioInput.value === "race" && target === 2;
  if (race) matches = matches.slice(0, -25);
  const result = pageResult(matches, target, pane.size, collection(pane).length);
  draw({ fromTop });
  window.setTimeout(() => {
    if (getPane() !== pane || pane.generation !== generation) return;
    pane.pending = false;
    if (fail) {
      pane.error = true;
      draw({ focus: "retry" });
      return;
    }
    if (!preserve) pane.scroll = 0;
    pane.result = result;
    pane.target = result.page ?? 1;
    draw({ focus, anchor, restore: true });
    announcement.textContent = result.page
      ? "Page " + result.page + " of " + result.pageCount + ". " + rangeText(result)
      : result.total ? "No matches" : "Collection is empty";
  }, race ? 1250 : fail ? 220 : 95);
}

function showRoute(route, push = false, focus) {
  rememberView();
  const oldPane = getPane();
  if (oldPane?.pending) {
    oldPane.generation++;
    oldPane.pending = false;
  }
  if (push) history.push(view);
  view = route;
  const pane = getPane();
  if (pane) requestPage(pane, pane.result?.page ?? pane.target, { preserve: true, focus, fromTop: true });
  else draw({ focus, fromTop: true, restore: true });
}

function goBack() {
  const previous = history.pop();
  if (previous) showRoute(previous, false, previous.returnTo);
  else showRoute({ section: view.section }, false, "heading");
}

function openDocument(kind, id, returnTo) {
  view.returnTo = returnTo;
  showRoute({ section: kind === "transcript" ? "transcripts" : "notes", item: { kind, id } }, true, "reader-title");
}

function draw({ focus, anchor, fromTop = false, restore = false } = {}) {
  if (!fromTop && !restore) rememberView();
  const previousFocus = fromTop ? "" : document.activeElement?.dataset.focus;
  const pane = getPane();
  const intakeScroll = fromTop ? 0 : main.querySelector(".intake-scroll")?.scrollTop ?? 0;
  const pickerScroll = fromTop ? 0 : main.querySelector(".composer .rows")?.scrollTop ?? 0;
  const input = document.activeElement;
  const cursor = !focus && input instanceof HTMLInputElement && input.type !== "checkbox"
    ? [input.selectionStart, input.selectionEnd] : null;
  renderSidebar();
  main.innerHTML = view.composer ? renderComposer() : view.item ? renderReader(pane) : renderCollection(pane);
  const rows = main.querySelector(".page-pane .rows");
  if (rows && pane) {
    rows.scrollTop = pane.scroll;
    if (anchor) {
      const row = [...rows.querySelectorAll("[data-row]")].find(element => element.dataset.row === anchor.id);
      if (row) {
        const edge = rows.querySelector("thead")?.getBoundingClientRect().bottom ?? rows.getBoundingClientRect().top;
        rows.scrollTop += row.getBoundingClientRect().top - edge - Math.max(0, anchor.offset);
        pane.scroll = rows.scrollTop;
      }
    }
  }
  const reader = main.querySelector(".reader");
  if (reader) reader.scrollTop = view.scroll ?? 0;
  const intakeArea = main.querySelector(".intake-scroll");
  if (intakeArea) intakeArea.scrollTop = intakeScroll;
  const pickerRows = main.querySelector(".composer .rows");
  if (pickerRows) pickerRows.scrollTop = pickerScroll;
  const target = focus || previousFocus;
  if (target) {
    const next = document.querySelector('[data-focus="' + CSS.escape(target) + '"]');
    const fallback = !next && target === pane?.focus ? rows?.querySelector("[data-row-action]") ?? rows : null;
    (next ?? fallback)?.focus({ preventScroll: true });
    if (cursor && next instanceof HTMLInputElement && cursor[0] !== null) next.setSelectionRange(...cursor);
  }
}

function renderSidebar() {
  const navigation = [
    ["transcripts", "▤"], ["notes", "▢"], ["jobs", "≋"],
    ...(scenarioInput.value === "trash" ? [["trash", "◇"]] : []),
  ];
  const active = activeJobs();
  const codes = [...new Set(data.transcripts.map(row => row.course))];
  const activeCourse = view.section === "transcripts" && !view.item ? getPane()?.course : "";
  sidebar.innerHTML = `
    <div class="brand"><span class="wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>Gist</div>
    <button class="primary" data-action="intake" data-focus="rail-intake" aria-expanded="${view.section === "transcripts" && !view.item && expanded}">＋ New transcript</button>
    <nav aria-label="Sections">${navigation.map(([section, icon]) => `
      <button class="nav" data-action="section" data-value="${section}" data-focus="nav-${section}" ${view.section === section ? 'aria-current="page"' : ""}>
        <span class="nav-icon" aria-hidden="true">${icon}</span>${headings[section]}
        ${section === "jobs" && active ? `<span class="badge" aria-label="${active} active jobs">${active}</span>` : ""}
      </button>`).join("")}</nav>
    <div class="rail-courses">
      <select aria-label="All courses" data-change="rail-course" data-focus="rail-course">
        <option value="">All courses · ${codes.length}</option>${courseOptions(codes, activeCourse)}
      </select>
      <p>Recent courses</p>
      ${codes.slice(0, 4).map(code => `<button class="nav shortcut" data-action="rail-course" data-value="${escape(code)}" data-focus="recent-${escape(code)}">${escape(code)}</button>`).join("")}
    </div>`;
}

function courseOptions(codes, selected) {
  return [...codes].sort((a, b) => a.localeCompare(b, "en", { numeric: true })).map(code =>
    `<option ${code === selected ? "selected" : ""}>${escape(code)}</option>`).join("");
}

function renderIntake() {
  return `<section class="intake" aria-labelledby="intake-title" ${expanded ? "" : "hidden"}>
    <div class="intake-heading"><h2 id="intake-title">New transcript</h2><button data-action="collapse" data-focus="collapse">Collapse</button></div>
    <div class="intake-scroll" tabindex="0" role="region" aria-label="Intake form">
      <form class="intake-grid" id="intake-form">
        <div class="intake-column">
          <div class="sources" aria-label="Source" role="group">${Object.entries({ files: "Files", mic: "Microphone", youtube: "YouTube" }).map(([key, label]) =>
            `<button type="button" data-action="source" data-value="${key}" data-focus="source-${key}" aria-pressed="${intake.source === key}">${label}</button>`).join("")}</div>
          ${renderIntakeSource()}
        </div>
        <div class="intake-column">
          <label>Course code<input name="course" data-intake="course" data-focus="intake-course" list="intake-courses" value="${escape(intake.course)}" required></label>
          <datalist id="intake-courses">${courseOptions(new Set(data.transcripts.map(row => row.course)))}</datalist>
          <label>Tags<input name="tags" data-intake="tags" data-focus="intake-tags" value="${escape(intake.tags)}" required></label>
          <button type="submit" class="primary" data-focus="intake-submit">${intake.source === "mic" ? intake.recording ? "Stop and transcribe" : "Start recording" : "Create transcript →"}</button>
          ${intake.status ? `<p class="form-message" role="status">${escape(intake.status)}</p>` : ""}
        </div>
      </form>
    </div>
  </section>`;
}

function renderIntakeSource() {
  if (intake.source === "youtube") return `<label>YouTube video link<input type="url" name="url" data-intake="url" data-focus="intake-url" placeholder="https://www.youtube.com/watch?v=…" value="${escape(intake.url)}" required></label>`;
  if (intake.source === "mic") return `<div class="drop">${intake.recording ? "Recording · sample microphone" : "Microphone recording"}</div>`;
  return `<button type="button" class="drop" data-action="sample-file" data-focus="add-file"><strong>Select or drop files</strong>MP4, M4A, MP3, MOV, OGG, WAV</button>
    ${intake.files.map((file, index) => `<div class="composer-actions"><small>${escape(file)}</small><button type="button" data-action="remove-file" data-value="${index}" aria-label="Remove ${escape(file)}">×</button></div>`).join("")}`;
}

function renderCollection(pane) {
  return `<section class="collection" aria-labelledby="heading">
    <header class="heading"><h1 id="heading" tabindex="-1" data-focus="heading">${headings[pane.section]}</h1>
      ${pane.section === "notes" ? '<button class="primary" data-action="compose" data-focus="new-note">＋ New note</button>' : ""}
    </header>
    ${pane.section === "transcripts" ? renderIntake() : "<div hidden></div>"}
    ${renderPane(pane)}
  </section>`;
}

function renderPane(pane) {
  return `<section class="page-pane" aria-label="${headings[pane.section]} list">
    <div class="filters" ${["notes", "linked"].includes(pane.section) ? "hidden" : ""}>${renderFilters(pane)}</div>
    <div class="status-strip" ${pane.error ? 'role="alert"' : 'role="status"'}>${pane.error
      ? 'Could not load this page. <button data-action="retry" data-focus="retry">Retry</button>'
      : pane.pending ? "Loading page…" : ""}</div>
    <div class="rows" tabindex="0" role="region" aria-label="List rows" aria-busy="${pane.pending}" data-focus="row-region">${renderRows(pane)}</div>
    ${renderPager(pane)}
  </section>`;
}

function renderFilters(pane) {
  if (pane.section === "jobs") return `<button data-action="job-filter" data-value="" data-focus="all-jobs" aria-pressed="${pane.course === ""}">All jobs</button>
    <button data-action="job-filter" data-value="active" data-focus="active-jobs" aria-pressed="${pane.course === "active"}">Active jobs · ${activeJobs()}</button>`;
  const search = isSelectionEnabled(pane);
  const select = pane.selected.size;
  return `${search ? `<input type="search" aria-label="Search ${headings[pane.section].toLowerCase()}" placeholder="Search title or course"
    data-focus="search" data-query value="${escape(pane.query)}">` : ""}
    ${pane.section === "transcripts" ? `<select aria-label="Filter by course" data-change="course" data-focus="course">
      <option value="">All courses</option>${courseOptions(new Set(data.transcripts.map(row => row.course)), pane.course)}
    </select><select aria-label="Sort order" data-change="order" data-focus="order">
      <option value="newest">Newest first</option><option value="oldest" ${pane.order === "oldest" ? "selected" : ""}>Oldest first</option>
    </select>` : ""}
    ${search ? `<button data-action="select-all" data-focus="select-all" ${!pane.result?.matching || pane.pending ? "disabled" : ""}>Select all ${number.format(pane.result?.matching ?? 0)} matches</button>
    ${select ? `<span class="selection-count" role="status">${select} selected</span>
      <button data-action="clear-selection" data-focus="clear-selection">Clear</button>
      ${pane.section === "transcripts" ? '<button class="danger" data-action="confirm-removal" data-focus="confirm-removal">Move to Trash</button>' : ""}` : ""}` : ""}`;
}

function renderRows(pane) {
  const result = pane.result;
  if (!result) return "";
  if (!result.rows.length) return `<p class="empty">${result.total ? "No matches. Change or clear the current filters." : "This collection is empty."}</p>`;
  if (["transcripts", "trash"].includes(pane.section)) return `
    <table aria-label="${headings[pane.section]}">
      <thead><tr><th scope="col">Title</th><th scope="col">${pane.section === "trash" ? "Type" : "Course"}</th><th scope="col">${pane.section === "trash" ? "Removed" : "Created"}</th></tr></thead>
      <tbody>${result.rows.map(row => `<tr data-row="${identity(row)}" ${isSelectionEnabled(pane) ? `aria-selected="${pane.selected.has(identity(row))}"` : ""}>
        <td>${renderOpen(row, row.title)}</td>
        <td><span class="badge">${escape(pane.section === "trash" ? row.kind : row.course)}</span></td>
        <td class="display-date"><time datetime="${new Date(row.created).toISOString()}">${date.format(row.created)}</time></td>
      </tr>`).join("")}</tbody>
    </table>`;
  return `<div class="cards">${result.rows.map(row => row.kind === "job" ? renderJob(row) : `
    <article class="item-card" data-row="${identity(row)}">
      <h3>${renderOpen(row, row.title)}</h3><p>${escape(row.preview)}</p>
      <small>${escape(row.course)} · ${date.format(row.created)}</small>
    </article>`).join("")}</div>`;
}

function renderOpen(row, label, actionKey = identity(row)) {
  return `<button class="row-link" data-action="open" data-kind="${row.kind}" data-value="${escape(row.id)}"
    data-row-action="true" data-focus="${escape(actionKey)}"><span class="row-mark" aria-hidden="true">${row.kind === "note" ? "▢" : "▤"}</span>${escape(label)}</button>`;
}

function renderJob(row) {
  const record = getRecord(row.sourceId);
  const note = getNote(row.noteId);
  const status = row.status === "Done" ? "Recognition done" : row.status === "Interrupted" ? "Recognition interrupted" : row.status === "Running" ? "Recognizing speech" : "Waiting to recognize";
  return `<article class="item-card" data-row="${identity(row)}">
    <h3>${escape(row.title)} <span class="badge">${row.status}</span></h3>
    <p>${escape(row.course)} · Whisper small · ${date.format(row.created)} · ${status}</p>
    <div class="job-actions">
      ${record && row.status === "Done" ? renderOpen(record, "Open transcript", row.id + "-transcript") : ""}
      ${note && row.status === "Done" ? renderOpen(note, "Open note", row.id + "-note") : ""}
      ${row.status === "Interrupted" ? `<button data-action="retry-job" data-value="${row.id}" data-focus="${row.id}-retry">Retry · small</button>` : ""}
    </div>
  </article>`;
}

function rangeText(result) {
  if (!result?.page) return "0 of 0";
  return number.format(result.start + 1) + "–" + number.format(result.start + result.rows.length) + " of " + number.format(result.matching);
}

function renderPager(pane) {
  const result = pane.result;
  const page = result?.page;
  const count = result?.pageCount ?? 0;
  const sizesForCollection = pane.section === "linked" ? [5, 10, 25] : [10, 25, 50, 100];
  const range = rangeText(result);
  const step = (label, glyph, target, disabled) => `<button type="button" class="arrow" data-action="page" data-page="${target}" data-focus="${label.toLowerCase()}" aria-label="${label}" ${disabled ? "disabled" : ""}>${glyph}</button>`;
  return `<footer class="pager ${variant}" aria-label="${headings[pane.section]} pagination">
    <span class="range" data-range>${result ? `<strong>${range.split(" of ")[0]}</strong> of ${range.split(" of ")[1]}` : "—"}</span>
    <label class="size">Rows per page <select aria-label="Rows per page" data-change="size" data-focus="size">${sizesForCollection.map(size =>
      `<option ${size === pane.size ? "selected" : ""}>${size}</option>`).join("")}</select></label>
    <nav class="pager-controls" aria-label="Pages">
      ${step("Previous page", "‹", page ? page - 1 : "", !page || page === 1)}
      ${page ? variant === "full" ? renderNumbers(page, count) : renderInlineEntry(page, count) : ""}
      ${step("Next page", "›", page ? page + 1 : "", !page || page === count)}
      ${variant === "full" && page ? '<button type="button" data-action="jump" data-focus="jump">Go to page…</button>' : ""}
    </nav>
  </footer>`;
}

function renderNumbers(page, count) {
  const candidates = count <= 7 ? Array.from({ length: count }, (_, index) => index + 1)
    : [...new Set([1, 2, page - 1, page, page + 1, count - 1, count].filter(value => value >= 1 && value <= count))].sort((a, b) => a - b);
  return candidates.map((value, index) =>
    (index && value - candidates[index - 1] > 1 ? '<span class="ellipsis" aria-hidden="true">…</span>' : "") +
    `<button type="button" data-action="page" data-page="${value}" data-focus="page-${value}"
      aria-label="Page ${value}" ${value === page ? 'aria-current="page"' : ""}>${number.format(value)}</button>`).join("");
}

function renderInlineEntry(page, count) {
  return `<form id="inline-jump" class="inline-jump" novalidate>
    <label for="inline-page">Page</label><input id="inline-page" name="page" type="text" inputmode="numeric"
      value="${page}" data-focus="inline-page" autocomplete="off" aria-label="Page number" aria-describedby="inline-total inline-error">
    <span id="inline-total" class="muted">of ${number.format(count)}</span>
    <button type="submit" data-focus="inline-submit">Go</button><span id="inline-error" class="entry-error" role="alert"></span>
  </form>`;
}

function renderReader(pane) {
  const { item } = view;
  const row = item.kind === "transcript" ? getRecord(item.id) : getNote(item.id);
  const origin = history.at(-1);
  const backLabel = origin?.item ? origin.item.kind === "note" ? "Note" : "Transcript" : headings[origin?.section ?? view.section];
  const source = item.kind === "note" && row ? getRecord(row.sourceId) : null;
  return `<article class="reader" aria-label="Reading view"><div class="reader-inner">
    <button data-action="back" data-focus="back">← ${backLabel}</button>
    <h1 tabindex="-1" data-focus="reader-title">${escape(row?.title ?? "Document unavailable")}</h1>
    ${row ? `<p class="muted"><span class="badge">${escape(row.course)}</span> · ${date.format(row.created)} · ${escape(row.id)}</p>` : ""}
    ${renderReadingActions(row, source)}
    ${row ? `<div class="reading" aria-label="${row.kind === "transcript" ? "Transcript text" : "Note text"}" tabindex="0">
      ${(row.kind === "transcript" ? bodyParagraphs : [row.preview, ...bodyParagraphs.slice(0, 3)]).map(text =>
        `<p>${escape(text)}</p>`).join("")}</div>` : ""}
    ${pane && row ? `<section class="linked" aria-labelledby="linked-title"><h2 id="linked-title">Notes for this transcript</h2>${renderPane(pane)}</section>` : ""}
  </div></article>`;
}

function renderReadingActions(row, source) {
  if (!row) return "";
  if (row.kind === "transcript") return `<p><button class="primary" data-action="compose" data-value="${row.id}" data-focus="reader-compose">＋ Create note</button></p>`;
  return `<p>${source ? renderOpen(source, "Open source transcript", "open-source") : '<span class="muted">Source unavailable</span>'}</p>`;
}

function renderComposer() {
  const term = view.query.trim().toLowerCase();
  const results = data.transcripts.filter(row => (row.title + " " + row.course).toLowerCase().includes(term));
  const result = pageResult(results, view.pickerPage, 25, data.transcripts.length);
  const source = getRecord(view.sourceId);
  return `<div class="reader"><div class="reader-inner">
    <button data-action="back" data-focus="back">← ${history.at(-1)?.item ? "Transcript" : "Notes"}</button>
    <h1 tabindex="-1" data-focus="reader-title">New note</h1>
    <section class="composer" aria-label="Transcript source">
      ${source ? `<p class="form-message">Selected: ${escape(source.title)} · ${escape(source.course)} · ${escape(source.id)}</p>` : ""}
      <label for="picker-search">Find a transcript by title or course</label>
      <input id="picker-search" type="search" data-picker-query data-focus="picker-search" value="${escape(view.query)}" placeholder="Search all transcripts">
      <div class="rows" role="region" aria-label="Source results">
        ${result.rows.map(row => `<button type="button" class="row-link" data-action="select-source" data-value="${row.id}" data-focus="source-${row.id}"
          aria-pressed="${row.id === view.sourceId}">${escape(row.title)} · ${escape(row.course)} · ${date.format(row.created)} · ${row.id}</button>`).join("")
          || '<p class="empty">No matching transcripts</p>'}
      </div>
      <div class="composer-actions">
        <button data-action="source-page" data-value="${(result.page ?? 1) - 1}" data-focus="sources-previous" ${!result.page || result.page <= 1 ? "disabled" : ""}>Previous sources</button>
        <span class="muted" role="status">${rangeText(result)}</span>
        <button data-action="source-page" data-value="${(result.page ?? 0) + 1}" data-focus="sources-next" ${!result.page || result.page >= result.pageCount ? "disabled" : ""}>Next sources</button>
      </div>
    </section>
  </div></div>`;
}

function jumpTo(value, field, error, success) {
  const pane = getPane();
  const count = pane.result?.pageCount ?? 0;
  const page = Number(value.trim());
  if (!/^\d+$/.test(value.trim()) || !Number.isSafeInteger(page) || page < 1 || page > count) {
    error.textContent = "Enter a whole number from 1 to " + number.format(count) + ".";
    field.setAttribute("aria-invalid", "true");
    field.focus();
    return;
  }
  success();
  requestPage(pane, page, { focus: variant === "full" ? "jump" : "inline-page" });
}

function openJump() {
  const result = getPane().result;
  const field = jump.querySelector("input");
  field.value = result.page;
  field.removeAttribute("aria-invalid");
  jump.querySelector("#jump-label").textContent = "Page number (1–" + number.format(result.pageCount) + ")";
  jump.querySelector("#jump-error").textContent = "";
  jump.showModal();
  field.focus();
  field.select();
}

function changeSize(pane, size) {
  const anchor = firstVisible();
  const matches = matched(pane);
  const rank = matches.findIndex(row => identity(row) === anchor?.id);
  const fallback = pane.result?.start ?? 0;
  pane.size = size;
  savedSizes[pane.section] = size;
  if (pane.section === "linked") {
    for (const other of pages.values()) {
      if (other !== pane && other.section === "linked") other.size = size;
    }
  }
  requestPage(pane, Math.floor((rank >= 0 ? rank : fallback) / size) + 1, { focus: "size", anchor });
}

function changeScope(pane, key, value, focus) {
  if (pane[key] === value) return;
  pane[key] = value;
  if (key !== "order") pane.selected.clear();
  requestPage(pane, 1, { focus });
}

function courseShortcut(code) {
  if (view.section !== "transcripts" || view.item || view.composer) {
    history = [];
    showRoute({ section: "transcripts" });
  }
  changeScope(getPane(), "course", code, "course");
}

function simulatedArrival(title = "New seminar recording", course = courseCodes[0]) {
  const recordId = "NEW" + ++added;
  const created = baseTime + added * 3600000;
  data.transcripts.unshift({ id: recordId, kind: "transcript", title, course, created, index: 0 });
  data.jobs.unshift({
    id: "J-" + recordId, kind: "job", title, course, created, index: 0, sourceId: recordId, status: "Queued",
  });
  announceMutation("A new job and transcript arrived.");
}

function announceMutation(message) {
  const pane = getPane();
  if (pane) requestPage(pane, pane.result?.page ?? pane.target, { preserve: true, anchor: firstVisible() });
  else draw();
  announcement.textContent = message;
}

function removeFromCollection(pane, keys) {
  const key = pane.section === "linked" ? "notes" : pane.section;
  data[key] = data[key].filter(row => !keys.has(identity(row)));
  pane.selected.clear();
  announceMutation("Collection updated.");
}

function simulate(action) {
  const pane = getPane();
  if (action === "arrival") return simulatedArrival();
  if (action === "restart") return reset({ restart: true });
  if (action === "failNext") {
    nextFailure = true;
    announcement.textContent = "The next list request will fail.";
    return;
  }
  if (!pane) return;
  if (action === "failure") {
    nextFailure = true;
    requestPage(pane, pane.target, { preserve: true });
  } else {
    const matches = action === "empty" ? collection(pane) : matched(pane).slice(-1);
    removeFromCollection(pane, new Set(matches.map(identity)));
  }
}

document.querySelector(".review").addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.variant) {
    variant = button.dataset.variant;
    document.querySelectorAll("[data-variant]").forEach(option =>
      option.setAttribute("aria-pressed", String(option === button)));
    draw();
  } else if (button.dataset.sim) {
    document.querySelector("#simulation").hidePopover();
    simulate(button.dataset.sim);
  } else if (button.id === "reset") reset();
});
scenarioInput.addEventListener("change", () => reset());
document.querySelector("#theme").addEventListener("change", event => {
  document.documentElement.dataset.theme = event.target.value;
});
document.querySelector("#accent").addEventListener("change", event => {
  document.documentElement.dataset.accent = event.target.value;
});

document.querySelector(".workspace").addEventListener("click", event => {
  const control = event.target.closest("[data-action]");
  if (!control) return;
  const { action, value } = control.dataset;
  const pane = getPane();
  switch (action) {
    case "section":
      history = [];
      showRoute({ section: value }, false, getPane({ section: value }).focus || "heading");
      break;
    case "intake":
      if (view.section === "transcripts" && !view.item) {
        expanded = !expanded;
        draw({ focus: expanded ? "collapse" : "rail-intake" });
      } else {
        expanded = true;
        history = [];
        showRoute({ section: "transcripts" }, false, "collapse");
      }
      break;
    case "collapse":
      expanded = false;
      draw({ focus: "rail-intake" });
      break;
    case "rail-course": courseShortcut(value); break;
    case "job-filter": changeScope(pane, "course", value, control.dataset.focus); break;
    case "page":
      requestPage(pane, Number(control.dataset.page), { focus: variant === "full" ? "page-" + control.dataset.page : "inline-page" });
      break;
    case "jump": openJump(); break;
    case "retry": requestPage(pane, pane.target, { preserve: true, focus: variant === "full" ? "jump" : "inline-page" }); break;
    case "open": openDocument(control.dataset.kind, value, control.dataset.focus); break;
    case "back": goBack(); break;
    case "compose":
      view.returnTo = control.dataset.focus;
      showRoute({ section: "notes", composer: true, sourceId: value, query: "", pickerPage: 1 }, true, "picker-search");
      break;
    case "select-source":
      view.sourceId = value;
      draw();
      break;
    case "source-page":
      view.pickerPage = Number(value);
      main.querySelector(".composer .rows").scrollTop = 0;
      draw();
      break;
    case "source":
      intake.source = value;
      draw();
      break;
    case "sample-file":
      intake.files.push("recording-" + (intake.files.length + 1) + ".m4a");
      draw();
      break;
    case "remove-file":
      intake.files.splice(Number(value), 1);
      draw({ focus: "add-file" });
      break;
    case "retry-job":
      data.jobs.find(job => job.id === value).status = "Queued";
      announceMutation("Job queued for retry.");
      break;
    case "select-all":
      pane.selected = new Set(matched(pane).map(identity));
      draw();
      break;
    case "clear-selection":
      pane.selected.clear();
      draw({ focus: "select-all" });
      break;
    case "confirm-removal":
      removeTarget = { pane, keys: new Set(pane.selected) };
      removeDialog.returnValue = "";
      removeDialog.querySelector("#remove-description").textContent = "Move " + number.format(removeTarget.keys.size) + " selected items?";
      removeDialog.showModal();
      break;
  }
});

document.querySelector(".workspace").addEventListener("change", event => {
  const { change } = event.target.dataset;
  const value = event.target.value;
  if (change === "rail-course") courseShortcut(value);
  else if (change === "size") changeSize(getPane(), Number(value));
  else if (change) changeScope(getPane(), change, value, change);
});

main.addEventListener("input", event => {
  const field = event.target;
  if (field.dataset.intake) intake[field.dataset.intake] = field.value;
  else if (field.hasAttribute("data-query")) changeScope(getPane(), "query", field.value);
  else if (field.hasAttribute("data-picker-query")) {
    view.query = field.value;
    view.pickerPage = 1;
    main.querySelector(".composer .rows").scrollTop = 0;
    draw();
  }
});

main.addEventListener("keydown", event => {
  if (event.key === "Escape" && event.target.closest("#inline-jump")) {
    event.preventDefault();
    const field = main.querySelector("#inline-page");
    field.value = getPane().result.page;
    field.removeAttribute("aria-invalid");
    main.querySelector("#inline-error").textContent = "";
    field.focus();
    field.select();
  }
  const pane = getPane();
  if (!pane || pane.pending || pane.error || !isSelectionEnabled(pane) || !event.target.closest(".page-pane .rows")) return;
  if (event.key.toLowerCase() === "a" && (event.metaKey || event.ctrlKey)) {
    event.preventDefault();
    pane.selected = new Set((pane.result?.rows ?? []).map(identity));
    draw();
  }
});

main.addEventListener("submit", event => {
  event.preventDefault();
  if (event.target.id === "inline-jump") {
    const input = event.target.elements.page;
    jumpTo(input.value, input, event.target.querySelector("#inline-error"), () => {});
  } else if (event.target.id === "intake-form") {
    if (intake.source === "mic" && !intake.recording) {
      intake.recording = true;
      draw();
    } else {
      intake.recording = false;
      intake.status = "Added to the simulated queue.";
      simulatedArrival(intake.source === "files" ? intake.files[0] ?? "Selected recording" : "New " + intake.source + " recording", intake.course);
    }
  }
});

document.querySelector("#jump-form").addEventListener("submit", event => {
  event.preventDefault();
  const field = event.target.elements.page;
  jumpTo(field.value, field, jump.querySelector("#jump-error"), () => jump.close());
});
document.querySelector("#cancel-jump").addEventListener("click", () => jump.close());
jump.addEventListener("close", () => main.querySelector('[data-focus="jump"]')?.focus({ preventScroll: true }));
removeDialog.addEventListener("close", () => {
  if (removeDialog.returnValue === "confirm" && removeTarget) {
    const { pane, keys } = removeTarget;
    data.trash.unshift(...collection(pane).filter(row => keys.has(identity(row))));
    removeFromCollection(pane, keys);
  }
  removeTarget = null;
});

reset();
