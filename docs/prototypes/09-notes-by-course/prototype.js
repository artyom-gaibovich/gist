// Prototype v1. Compare a source column (?variant=A) with a source line (?variant=B).
const $ = selector => document.querySelector(selector);
const escapeText = text => String(text).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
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
const svg = key => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[key]}"/></svg>`;
const params = new URLSearchParams(location.search);
const variant = location.hash.slice(1) || params.get("variant");
const main = $("main"), root = $("#root"), picker = $("#picker");
let db, view, kind, draft, historyStack, intake, fault, lose, ticket = 0, verification = 0;
let layout = variant === "B" ? "B" : "A";
const emptyView = size => ({selected:[],oldest:false,page:1,size,scroll:0});
const current = () => view[kind];
const orderNames = ["Newest first","Oldest first"];
const title = () => kind === "notes" ? "Notes" : "Transcripts";
const badge = course => course ? `<span class="badge">${course}</span>` : "Unknown";
const label = selected => selected.join(" + ") || "All courses";
const unavailable = "Source unavailable";
const trigger = (id,name,value) => `<button class="trigger" id="${id}" aria-label="${name} · ${value}" aria-expanded="false" aria-haspopup="listbox"><span>${value}</span>⌄</button>`;
function reset() {
  const scenario = $("#scenario").value;
  db = library();
  view = {notes:emptyView(10),transcripts:emptyView(25)};
  intake = {expanded:false,course:"BIO210", opt:true, instruction:"Include examples from the field study."};
  kind = "notes"; draft = null; fault = ""; lose = false;
  const notes = view.notes;
  if (scenario === "1") notes.page = 3;
  if (scenario === "2") {
    intake.expanded = true;
    Object.assign(view.transcripts,{selected:["BIO210"],oldest:true,size:10,page:2});
    notes.selected = ["ART105"];
  }
  if (scenario === "3") notes.selected = ["CS101"];
  if (["4","5"].includes(scenario)) Object.assign(notes,{selected:courses.slice(0,2),oldest:true,page:2,scroll:85});
  if (scenario === "6") notes.oldest = true;
  if (scenario === "7") { notes.selected = ["CS101"]; fault = "slow"; }
  if (scenario === "8") notes.page = 6;
  if (scenario === "9") { notes.selected = ["MATH204"]; notes.page = 2; fault="error"; }
  if (scenario === "10") db.notes.length = 0;
  collection();
  if (scenario === "4") { compose(); choose("T001"); }
}
function status() {
  $("#log").textContent = [fault && "Next lookup · "+fault, lose && "Source loss armed", db.calls.length+" simulated requests",
    ...db.calls.map(call=>call.id+" ← "+call.source)].filter(Boolean).join(" · ");
  $("#simulate").textContent = fault || lose ? "Armed •" : "Simulate";
}
function reply(callback) {
  const behavior = fault;
  fault = ""; status();
  if (behavior === "slow" || behavior === "late") setTimeout(()=>callback(behavior==="late"),3000);
  else callback(behavior==="error");
}
function save() {
  const rows = $(".collection-rows");
  if (rows) current().scroll = rows.scrollTop;
}
function start() {
  ticket++; verification++;
  closePicker(false); hidePreview();
  main.scrollTop = 0;
}
function navigate(destination) {
  save(); kind = destination; collection();
}
function availableCourses() {
  return kind==="notes" && db.notes.some(n=>n.course==="HIST110") ? courses : courses.slice(0,4);
}
function sidebar() {
  const selected = current().selected;
  const options = availableCourses();
  $("aside").innerHTML = `<div class="brand">${svg("wave")}Gist</div>
    <button class="primary" id="intakeToggle">${svg("plus")}New transcript</button>
    ${["transcripts","notes","processing"].map(key=>`<button class="nav" id="${key}" ${key===kind && !$("#jobs") ? 'aria-current="page"' : ""}>${svg(key==="processing"?"wave":key)}${key[0].toUpperCase()+key.slice(1)}</button>`).join("")}
    <hr>${trigger("sidePicker","All courses","All courses · "+options.length)}<p>Recent courses</p>
    ${courses.slice(0,4).map(c=>`<button class="nav shortcut" aria-pressed="${selected.includes(c)}" data-code="${c}"><span>${c}</span>${selected.includes(c)?"<b>✓</b>":""}</button>`).join("")}
    <hr><button class="nav" id="appearance">Appearance</button>`;
  $("#intakeToggle").onclick = () => { intake.expanded = !$("#intake") || !intake.expanded; navigate("transcripts"); };
  $("#appearance").onclick = () => $("#theme").focus();
  $("#processing").onclick = processing;
  $("#transcripts").onclick = () => navigate("transcripts");
  $("#notes").onclick = () => navigate("notes");
  for (const button of document.querySelectorAll("[data-code]")) button.onclick = () => {
    filter([button.dataset.code]); $('[data-code="'+button.dataset.code+'"]').focus();
  };
  $("#sidePicker").onclick = () => menu("sidePicker",options,selected,true);
}
function filter(selected) {
  Object.assign(current(),{selected,page:1,scroll:0});
  if (!$(".collection-pane")) return collection();
  sidebar(); toolbar(); load();
}
function toolbar() {
  $(".collection-controls").innerHTML = trigger("course","Course",label(current().selected))+
    trigger("order","Sort by",orderNames[Number(current().oldest)]);
  $("#course").onclick = () => menu("course",availableCourses(),current().selected);
  $("#order").onclick = () => menu("order",orderNames,[orderNames[Number(current().oldest)]],true);
}
function closePicker(focus = true) {
  if (picker.hidden) return;
  picker.hidden=true;
  const button = $("#"+picker.dataset.trigger);
  button?.setAttribute("aria-expanded","false");
  if (focus) button?.focus({preventScroll:true});
  picker.replaceChildren();
}
function menu(id,options,initial,single=false) {
  if (!picker.hidden && picker.dataset.trigger===id) return closePicker();
  closePicker(false);
  const sort = id==="order";
  picker.dataset.trigger=id;
  picker.hidden=false;
  picker.innerHTML = `${sort?"":'<input role="combobox" aria-controls="options" aria-expanded="true" aria-label="Search courses" placeholder="Search by code">'}
    <div class="options" role="listbox" aria-label="${sort?"Sort by":"Course"}" aria-multiselectable="${!single}" id="options" tabindex="-1"></div>`;
  const input = picker.querySelector("input"), list = $("#options"), control = input || list;
  let index = sort ? options.indexOf(initial[0]) : 0, values, selected = initial;
  function paint() {
    $("#"+id).setAttribute("aria-expanded","true");
    const q = input?.value.trim().toLowerCase() || "";
    values = options.filter(code => code.toLowerCase().includes(q));
    if (!sort && !q) values.unshift("");
    list.innerHTML = values.map((value,i)=>{
      const checked = value ? selected.includes(value) : !selected.length;
      return `<button role="option" tabindex="-1" id="opt${i}" aria-selected="${checked}" class="${i===index?"highlight":""}">${value||"All courses"}${checked?"<span>✓</span>":""}</button>`;
    }).join("") || "<p>No matches</p>";
    if (values.length) control.setAttribute("aria-activedescendant","opt"+index);
    else control.removeAttribute("aria-activedescendant");
    [...list.children].forEach((el,i) => { if (values.length) el.onclick = () => select(values[i]); });
    const box = $("#"+id).getBoundingClientRect();
    picker.style.cssText = "width:265px;left:"+Math.min(innerWidth-275,box.left)+"px;top:"+(box.bottom+4)+"px;max-height:"+(innerHeight-box.bottom-12)+"px";
    $(".highlight")?.scrollIntoView({block:"nearest"});
  }
  function select(value) {
    if (sort) {
      current().oldest = value===orderNames[1]; filter(current().selected);
    } else {
      selected = !value ? [] : single ? [value] : selected.includes(value) ? selected.filter(x=>x!==value) : [...selected,value];
      if (id==="local") changeCourses(selected);
      else filter(selected);
    }
    if (!value || single) return closePicker();
    paint(); control.focus();
  }
  if (input) input.oninput = () => { index=0; paint(); };
  picker.onkeydown = e => {
    if (e.key==="Escape" || e.key==="Tab") { e.preventDefault(); return closePicker(); }
    if (!values.length) return;
    if (e.key==="Enter") { e.preventDefault(); select(values[index]); }
    if (["ArrowDown","ArrowUp"].includes(e.key)) {
      e.preventDefault(); index=(index+(e.key==="ArrowDown"?1:-1)+values.length)%values.length; paint();
    }
  };
  paint(); control.focus();
}
document.addEventListener("pointerdown",e=>{
  if (!picker.hidden && !picker.contains(e.target) && !e.target.closest("#"+picker.dataset.trigger)) closePicker(false);
});
window.addEventListener("resize",()=>closePicker());

function collection(focus) {
  start(); draft=null; historyStack=[];
  const notes = kind==="notes";
  main.innerHTML = `<div class="collection-page">
    <header><h1>${title()}</h1>${notes?`<button class="primary" id="new">${svg("plus")}New note</button>`:""}</header>
    ${!notes && intake.expanded ? `<section id="intake"><header><h2>New transcript</h2><button id="collapse" aria-label="Collapse">×</button></header>
      <div class="intake-scroll"><div class="inline-grid"><div class="stack"><label>Course code<input id="code" value="${escapeText(intake.course)}"></label>
      <label><input id="opt" type="checkbox" ${intake.opt?"checked":""}> Generate a note</label></div>
      <label>Additional instruction<textarea id="instruction">${escapeText(intake.instruction)}</textarea></label></div>
      <p>Draft only · Whisper small · Auto language</p></div></section>`:""}
    <div class="collection-pane"><div class="collection-controls"></div>
      <div class="collection-rows" tabindex="0" role="region" aria-label="${title()} rows"></div>
      <footer class="collection-pager"></footer>
    </div></div>`;
  if (notes) $("#new").onclick = ()=>compose();
  if ($("#intake")) {
    $("#collapse").onclick = ()=> { save(); intake.expanded=false; collection(); };
    $("#code").oninput = e=> intake.course=e.target.value;
    $("#opt").onchange = e=> intake.opt=e.target.checked;
    $("#instruction").oninput = e=> intake.instruction=e.target.value;
  }
  sidebar(); toolbar(); load(focus);
}
let hoverTimer;
function hidePreview() { clearTimeout(hoverTimer); $(".peek")?.remove(); }
function preview(button,row) {
  hidePreview();
  const panel = document.createElement("div");
  panel.className="peek"; panel.setAttribute("aria-hidden","true");
  panel.innerHTML = `<strong>${row.title}</strong><div>${row.course||"Unknown course"} · ${displayDate(row.created)} · ${row.id}</div>
    ${row.prompt?`<div>Source transcript · ${row.label} · ${row.source||unavailable}</div><div>Template · ${row.prompt}</div><div>${row.excerpt}</div>`:""}`;
  document.body.append(panel);
  const box=button.getBoundingClientRect();
  panel.style.left = box.left+"px";
  panel.style.top = (box.bottom+panel.offsetHeight+55 < innerHeight ? box.bottom+3 : Math.max(0,box.top-panel.offsetHeight-3))+"px";
}
function table(rows) {
  const notes = kind==="notes", column = layout==="A";
  const middle = !notes ? '<th class="meta">Section</th><th class="meta">Order</th>' :
    (column?'<th class="col-source">Source transcript</th>':"")+'<th class="col-prompt">Template</th>';
  return `<table class="${layout}" aria-label="${title()}"><thead><tr><th>${notes?"Note title":"Title"}</th><th class="col-course">Course</th>${middle}<th class="col-date">Created</th></tr></thead>
    <tbody>${rows.map(r=>{
      const source = r.source ? r.label : unavailable;
      const full = [r.title,r.course||"Unknown course",notes && "Source transcript · "+source, r.prompt,displayDate(r.created),r.excerpt].filter(Boolean).join(". ");
      return `<tr data-row="${r.id}"><td><button class="row-link" id="row-${r.id}" aria-label="${escapeText(full)}">
        ${svg(notes?"notes":"library")}<span class="cut"><strong class="cut">${r.title}</strong>
        ${notes && !column ? `<span class="cut sub source-line"><b>Source</b> · ${source}</span>`:""}</span></button></td>
        <td class="course-cell">${badge(r.course)}</td>
        ${notes ? (column?`<td><span class="cut">${source}</span></td>`:"")+`<td><span class="cut">${r.prompt}</span></td>`:"<td>—</td><td>—</td>"}
        <td>${displayDate(r.created)}</td></tr>`;
    }).join("")}</tbody></table>`;
}
function load(focus) {
  hidePreview();
  const version=++ticket, state=current(), box=$(".collection-rows"), pager=$(".collection-pager");
  box.innerHTML = `<p class="collection-empty" role="status">Loading ${kind}…</p>`;
  pager.innerHTML = "—";
  reply(failed=>{
    if (ticket!==version) return;
    if (failed) {
      box.innerHTML=`<div class="collection-empty stack" role="alert">Could not load ${kind} on page ${state.page}.<button class="secondary" id="retry">Retry</button></div>`;
      $("#retry").onclick = ()=>load("first");
      return;
    }
    const result=db.page(kind,state);
    const empty = state.selected.length ? "No "+kind+" for "+label(state.selected)+"." : "No "+kind+" yet.";
    box.innerHTML = result.total ? table(result.rows) :
      `<div class="collection-empty stack"><h2>${empty}</h2><p>${kind==="notes"?"Choose New note to start from a transcript.":"Try a different course."}</p></div>`;
    box.onscroll=hidePreview;
    for (const row of result.rows) {
      const button=$("#row-"+row.id), tr=button.closest("tr");
      tr.onclick=()=>openDoc(kind,row.id);
      button.onfocus=()=> { if (button.matches(":focus-visible")) preview(button,row); };
      button.onblur=()=>{ hidePreview();button.classList.remove("restored"); };
      tr.onmouseenter=()=>{ hoverTimer=setTimeout(()=>preview(button,row),420); };
      tr.onmouseleave=hidePreview;
    }
    pagination(result);
    // Install the full pager first. It changes the scroll range at narrow widths.
    box.scrollTop=state.scroll;
    if (focus) {
      const target = focus==="first" ? $(".row-link")||box : $("#"+focus);
      target?.focus({preventScroll:true});
      if (target?.classList.contains("row-link")) { target.classList.add("restored"); hidePreview(); }
    }
  });
}
function go(page) {
  Object.assign(current(),{page,scroll:0}); load("page"+page);
}
function pagination({range,count}) {
  const {size,page}=current();
  $(".collection-pager").innerHTML=`<span role="status" class="collection-range">${range}</span>
    <label>Rows per page <select id="size">${[10,25,50,100].map(n=>`<option ${n===size?"selected":""}>${n}</option>`).join("")}</select></label>
    <nav aria-label="Pages"><button aria-label="Previous page" data-page="${page-1}" ${page<=1?"disabled":""}>‹</button>
    ${Array.from({length:count},(_,i)=>`<button aria-label="Page ${i+1}" id="page${i+1}" data-page="${i+1}" ${page===i+1?'aria-current="page"':""}>${i+1}</button>`).join("")}
    <button aria-label="Next page" data-page="${page+1}" ${page>=count?"disabled":""}>›</button>
    ${count?'<button id="jump">Go to page…</button>':""}</nav>`;
  document.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>go(+b.dataset.page));
  $("#size").onchange=e=>{
    const edge=$("thead")?.getBoundingClientRect().bottom;
    const index=[...document.querySelectorAll("tbody tr")].findIndex(tr=>tr.getBoundingClientRect().bottom>edge);
    current().size=+e.target.value;
    go(1+Math.floor(((page-1)*size+Math.max(index,0))/current().size));
  };
  if (!count) return;
  $("#jump").onclick=()=>{
    $("#number").max=count; $("#number").value=page;
    $("dialog").showModal(); $("#number").select();
  };
  $("#cancelJump").onclick=()=>$("dialog").close();
  $("dialog form").onsubmit=e=>{e.preventDefault();$("dialog").close();go(+$("#number").value);};
}

function openDoc(type,id,backFocus) {
  save();
  const row = db[type==="notes"?"notes":"sources"].find(item=>item.id===id);
  historyStack.push({type,row,backFocus:backFocus||"row-"+id,scroll:main.scrollTop,linked:1});
  reader();
}
function back() {
  const last = historyStack.pop();
  if (historyStack.length) reader(last);
  else if (last.backFocus==="jobs") processing();
  else collection(last.backFocus);
}
function reader(returning) {
  start();
  const item=historyStack.at(-1), {row:r,type}=item;
  const notes=type==="notes", previous=historyStack.at(-2);
  const links=db.notes.filter(n=>n.source===r.id).sort(byTime).reverse();
  const label=previous ? previous.type==="notes"?"Note":"Transcript" : item.backFocus==="jobs"?"Processing":title();
  main.innerHTML=`<div class="stack document">
    <header><button class="back" id="back">← ${label}</button>${!notes?'<button id="direct" class="primary">＋ Create note</button>':""}</header>
    <h1>${r.title}</h1>
    <div class="actions">${badge(r.course)}<p>${displayDate(r.created)} · ${r.id}${notes?" · "+r.prompt+" · Mock provider · study-v1":""}</p></div>
    ${notes ? `<button id="source" class="secondary" ${r.source?"":"disabled"}>${r.source?"Source transcript":"Source unavailable"} · ${r.label}</button>
    <section><article>${r.prompt==="Practice questions" ?
      `<h2>Practice questions</h2><ol><li>${r.question}</li><li>What would change if one assumption were removed?</li></ol><h3>Answer guide</h3><p>${r.excerpt}</p>` :
      `<h2>Key idea</h2><p>${r.excerpt}</p><h3>Check your understanding</h3><p>${r.question}</p>`}

    ${r.instruction?`<p>Saved instruction · ${escapeText(r.instruction)}</p>`:""}</article></section>`
    : `<section>${r.speech||"No usable speech."}</section><h2>Linked notes</h2><div id="linked"></div>`}
    </div>`;
  $("#back").onclick=back;
  if (notes) $("#source").onclick=()=>openDoc("sources",r.source,"source");
  else {
    $("#direct").onclick=()=>compose(r.id);
    function linked() {
      const first=(item.linked-1)*5;
      $("#linked").innerHTML=links.slice(first,first+5).map(n=>`<button class="linked" id="link-${n.id}">${n.title}<span class="sub">${n.prompt} · ${n.excerpt}</span></button>`).join("")+
        (links.length?`<div class="picker-pages"><p>${first+1}–${Math.min(first+5,links.length)} of ${links.length}</p>
        <button id="older" ${first?"":"disabled"}>Previous</button><button id="more" ${first+5<links.length?"":"disabled"}>Next</button></div>`:"<p>No linked notes yet.</p>");
      for (const n of links.slice(first,first+5)) $("#link-"+n.id).onclick=()=>openDoc("notes",n.id,"link-"+n.id);
      if (links.length) {
        $("#older").onclick=()=>{item.linked--;linked();};
        $("#more").onclick=()=>{item.linked++;linked();};
      }
    }
    linked();
  }
  main.scrollTop=returning?.scroll||0;
  $("#"+(returning?.backFocus||"back"))?.focus({preventScroll:true});
}

function compose(id) {
  save(); const scroll=main.scrollTop;
  start();
  draft={selected:id?[]:[...view.notes.selected],term:"",page:1,size:25,template:0,instruction:"",scroll};
  main.innerHTML=`<div class="collection-page"><header><h1>New note</h1><button class="back" id="cancel">Cancel</button></header>
    <div class="compose">
      <section class="stack">
        <div><label>Course</label>${trigger("local","Course",label(draft.selected))}</div>
        <label>Source transcript<input id="search" placeholder="Search by title or code" autocomplete="off"></label>
        <div id="choices"></div>
      </section>
      <section class="stack fields">
        <div id="selected" role="status"></div>
        <label>Template<select id="template">${prompts.map(([name],i)=>`<option value="${i}">${name}</option>`).join("")}</select></label>
        <p id="prompt">${prompts[0][1]}</p>
        <label>Additional instruction (optional)<textarea id="instructions" rows="3"></textarea></label>
        <p>Mock provider · study-v1<br>Whisper runs locally. This preview simulates sending the transcript, prompt and instruction. Nothing leaves this page.</p>
        <div class="actions"><button id="create" class="primary" disabled>Create note →</button></div>
      </section>
    </div></div>`;
  $("#cancel").onclick=()=>{
    if (id) { const saved=draft.scroll; draft=null; reader({scroll:saved,backFocus:"direct"}); }
    else collection("new");
  };
  $("#local").onclick=()=>menu("local",availableCourses(),draft.selected);
  $("#search").oninput=e=>{ draft.term=e.target.value; draft.page=1; choices(); };
  $("#template").onchange=e=>{ draft.template=+e.target.value; $("#prompt").textContent=prompts[draft.template][1]; };
  $("#instructions").oninput=e=>draft.instruction=e.target.value;
  $("#create").onclick=()=>{
    if (!draft?.verified || $("#create").disabled) return;
    $("#create").disabled=true;
    if (lose) {
      db.lookup(draft.id,[]).speech="";
      lose=false; status(); choices();
    }
    const note=db.create(draft);
    if (!note) return selected(null,"Transcript unavailable. Choose another source.");
    processing();
  };
  selected(null); choices();
  if (id) choose(id);
  $("#search").focus();
}
function selected(row,message) {
  draft.verified=row?.id;
  $("#create").disabled=!row;
  $("#selected").innerHTML=row ? `${badge(row.course)} ${row.title}<span class="sub">${row.id} · ${displayDate(row.created)}</span>`
    : message||"Select a transcript to review its course.";
}
function choose(id) {
  const version=++verification;
  draft.id=id;
  selected(null,"Checking transcript…");
  markChoice();
  reply(failed=>{
    if (version!==verification) return;
    const source=db.lookup(id,draft.selected);
    if (failed) {
      selected(null,'Could not check the transcript. <button id="retryCheck">Retry</button>');
      $("#retryCheck").onclick=()=>choose(id);
    } else if (!source?.speech) selected(null,"No usable speech. Choose another transcript.");
    else selected(source);
  });
}
function changeCourses(selectedCourses) {
  draft.selected=selectedCourses; draft.page=1;
  $("#local span").textContent=label(selectedCourses);
  $("#local").setAttribute("aria-label","Course · "+label(selectedCourses));
  verification++;
  if (draft.id && !db.lookup(draft.id,selectedCourses)) {
    draft.id=undefined;
    selected(null,"The previous transcript is outside these courses. Choose another.");
  } else if (draft.id && !draft.verified) choose(draft.id);
  choices();
}
function markChoice() {
  for (const button of document.querySelectorAll("[data-id]")) {
    const checked=button.dataset.id===draft.id;
    button.setAttribute("aria-pressed",String(checked));
    button.querySelector("b").textContent=checked?"✓":"";
  }
}
function choices() {
  const version=++ticket;
  $("#choices").innerHTML='<p role="status">Loading transcripts…</p>';
  reply(failed=>{
    if (version!==ticket) return;
    if (failed) {
      $("#choices").innerHTML='<p role="alert">Could not load transcripts.</p><button id="retrySource">Retry</button>';
      $("#retrySource").onclick=()=>{ choices(); $("#search").focus(); };
      return;
    }
    const result=db.page("sources",draft);
    $("#choices").innerHTML=`<div class="picker-pages"><p role="status">${result.range}</p>
      ${result.count>1?`<button id="prevSource" ${draft.page===1?"disabled":""}>Previous</button><button id="nextSource" ${draft.page===result.count?"disabled":""}>Next</button>`:""}</div>
      <div class="list">${result.rows.map(row=>`<button data-id="${row.id}"><span>${row.title}
        <small class="sub">${row.course} · ${displayDate(row.created)} · ${row.id}${row.speech?"":" · No speech"}</small></span><b></b></button>`).join("") ||
        "<p>No matching transcripts. Change the course or search.</p>"}</div>`;
    if (result.count>1) {
      $("#prevSource").onclick=()=>{draft.page--;choices();$("#search").focus();};
      $("#nextSource").onclick=()=>{draft.page++;choices();$("#search").focus();};
    }
    for (const button of document.querySelectorAll("[data-id]")) button.onclick=()=>choose(button.dataset.id);
    markChoice();
  });
}
function processing() {
  save(); start(); historyStack=[]; draft=null; status();
  main.innerHTML=`<div class="stack document" id="jobs"><header><h1>Processing</h1><button class="secondary" id="return">Back to Notes</button></header>
    ${db.calls.slice().reverse().map(call=>{
      const n=db.notes.find(note=>note.id===call.id);
      return `<section class="stack"><div>${badge(n.course)} · Completed · ${n.id} ← ${n.source}</div><h2>${n.title}</h2>
      <p>Mock provider · study-v1 · ${n.prompt}</p><button class="secondary" data-job="${n.id}">Open note</button></section>`;
    }).join("")||"<p>No simulated requests yet.</p>"}</div>`;
  sidebar(); $("#processing").setAttribute("aria-current","page");
  $("#return").onclick=()=>navigate("notes");
  for (const button of document.querySelectorAll("[data-job]")) button.onclick=()=>openDoc("notes",button.dataset.job,"jobs");
}

function switchTo(next) {
  layout=next;
  $("#variant").textContent=next==="A"?"A · Column":"B · Under title";
  if ($("table") && kind==="notes") {
    const focus=document.activeElement.id;
    save(); load(focus);
  }
}
function cycle() {
  switchTo(layout==="A"?"B":"A");
  const url=new URL(location.href);
  url.hash=""; url.searchParams.set("variant",layout);
  try { history.replaceState(null,"",url); } catch { location.hash=layout; }
}
for (const button of document.querySelectorAll(".switch button")) button.onclick=cycle;
document.addEventListener("keydown",event=>{
  if (event.key==="Escape") hidePreview();
  if (event.target.closest('input,textarea,select,[contenteditable],dialog,#picker') || event.metaKey || event.altKey || event.ctrlKey) return;
  if (event.key==="ArrowLeft" || event.key==="ArrowRight") {event.preventDefault();cycle();}
});
$("#theme").onchange=e=>document.documentElement.dataset.theme=e.target.value;
$("#accent").onchange=e=>document.documentElement.dataset.accent=e.target.value;
$("#rail").onchange=e=>root.classList.toggle("wide",!e.target.checked);
$("#scenario").onchange=$("#reset").onclick=reset;
for (const button of document.querySelectorAll("[data-sim]")) button.onclick=()=>{
  if (button.dataset.sim==="loss") lose=true;
  else fault=button.dataset.sim;
  status(); $("#sim").hidePopover();
};
switchTo(layout);
reset();
