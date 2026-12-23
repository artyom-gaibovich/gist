import {notes} from "./fixtures.js";
import {element, parse, preview, payload, render} from "./render.js";

const $ = selector => document.querySelector(selector);
const main = $("main"), article = $("article"), toc = $("#toc"), fixture = $("#fixture");
const dialog = $("dialog"), formats = $("#formats"), outline = $("#outline");
const saved = new Map();
let mode = "preview", key = 0, layout = "B", stop, portable, timer;
const note = () => notes[key];
const simulation = () => $("#simulate").value;
notes.forEach(({title},i)=>fixture.add(new Option(title,i)));
const mock = window.mock = {clipboard:null, launches:[]};

function status(message) {
  const box = $("#status");
  clearTimeout(timer);
  box.hidden = !message;
  box.textContent = message;
  timer = setTimeout(()=>box.hidden=true,2700);
}

function show(...children) {
  $("#message").replaceChildren(...children);
  dialog.showModal();
}
$("#close").onclick = () => dialog.close();
function inspect() {
  const {format, text, html} = mock.clipboard;
  const items = [element("h2","Simulated clipboard"),element("p",format)];
  if (html) items.push(element("pre",html),element("p","Plain alternative"));
  show(...items,element("pre",text));
}
$("#details").onclick = () => {
  const last = element("button","Inspect last copy");
  last.onclick = inspect;
  last.disabled = !mock.clipboard;
  show(element("h2","Note details"),
  element("p",key === 7 ? "Source unavailable" : "Source · " + note().title + ".m4a"),
  element("p","Prompt · Lecture notes"),element("p","Request · Keep worked examples."),
  element("p","Provider · Offline simulation"),last);
};

function open(url) {
  if (simulation() === "Launch error") return status("Could not open the browser.");
  mock.launches.push(url);
  status("Simulated launch · "+url);
}

function copy(format, text, html) {
  if (simulation() === "Copy denied") {
    const alert = element("p","Copy failed. Press ⌘C to copy the selection.");
    alert.setAttribute("role","alert");
    const plain = element("pre",text);
    const rich = html?.cloneNode(true);
    show(element("h2",format),alert,...(rich ? [rich,element("p","Plain alternative · Formatting will be lost.")] : []),plain);
    const range = document.createRange();
    range.selectNodeContents(rich || plain);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    return;
  }
  mock.clipboard = {format,text,html:html?.innerHTML};
  status("Simulated copy · " + format);
  const check = element("button","Inspect");
  check.onclick = inspect;
  $("#status").append(check);
}
function menu(visible) {
  formats.hidden = !visible;
  $("#copy").setAttribute("aria-expanded",visible);
  if (visible) formats.firstElementChild.focus();
}
$("#copy").onclick = () => menu(formats.hidden);
[...formats.children].forEach((button,i) => button.onclick = () => {
  menu(false);
  $("#copy").focus();
  copy(["Markdown","plain text","formatted text"][i],i ? portable.text : note().body,i === 2 && portable.html || undefined);
});

function position() {
  const top = main.getBoundingClientRect().top;
  const nodes = [...article.children];
  const index = nodes.findIndex(node=>node.getBoundingClientRect().bottom > top+1);
  return {index,offset: nodes[index]?.getBoundingClientRect().top-top};
}
function restore(mark) {
  const node = article.children[mark?.index];
  if (!node || mark.index === 0 && mark.offset >= 0) main.scrollTop = 0;
  else main.scrollTop += node.getBoundingClientRect().top - main.getBoundingClientRect().top - mark.offset;
}
function preserve(update) {
  const mark = position();
  update();
  restore(mark);
}
function expand(on) {
  toc.hidden = !on;
  outline.setAttribute("aria-expanded", on);
}
outline.onclick = () => {
  expand(toc.hidden);
  if (!toc.hidden) toc.querySelector("[aria-current]")?.focus();
};
document.addEventListener("keydown",event=>{
  if (dialog.open) return;
  if (event.key === "Escape") {
    if (!formats.hidden) { menu(false); $("#copy").focus(); }
    else if (!toc.hidden && layout !== "B") { expand(false); outline.focus(); }
  }
  if (["ArrowDown","ArrowUp"].includes(event.key)) {
    const host = event.target.closest("nav,#formats");
    if (!host) return;
    event.preventDefault();
    const next = event.key === "ArrowDown" ? "nextElementSibling" : "previousElementSibling";
    event.target[next]?.focus();
  }
});
document.addEventListener("pointerdown",event=>{
  if (!event.target.closest("#actions")) menu(false);
  if (!event.target.closest("nav,#outline") && layout === "C") expand(false);
});
$("#top").onclick = () => { main.scrollTop = 0; main.focus(); };
function track() {
  const edge = main.getBoundingClientRect().top+42;
  let active = toc.firstElementChild;
  for (const button of toc.children) {
    if (article.children[button.dataset.index].getBoundingClientRect().top > edge) break;
    active = button;
  }
  if (!active || active.hasAttribute("aria-current")) return;
  toc.querySelector("[aria-current]")?.removeAttribute("aria-current");
  active.setAttribute("aria-current","location");
  if (!toc.contains(document.activeElement)) active.scrollIntoView({block:"nearest"});
}
main.onscroll = track;

function load(mark) {
  stop?.();
  menu(false);
  status("");
  article.replaceChildren();
  toc.replaceChildren();
  const blocks = parse(note().body,simulation() === "Parse error");
  const jobs = [], counts = new Map();
  const failed = blocks[0].failed;
  for (const [i,block] of blocks.entries()) {
    if (block.heading) {
      const n = (counts.get(block.heading)||0)+1;
      counts.set(block.heading,n);
      const button = element("button",block.heading+(n>1 ? " ("+n+")" : ""));
      button.dataset.index = i;
      button.dataset.depth = block.depth;
      button.onclick = () => {
        if (layout !== "B") expand(false);
        const dest = article.children[i];
        dest.focus({preventScroll:true});
        main.scrollTop += dest.getBoundingClientRect().top-main.getBoundingClientRect().top-22;
      };
      toc.append(button);
    }
    const node = failed ? element("pre",block.source,"literal") : preview(block,jobs,code=>copy("code",code),open);
    node.tabIndex = -1;
    if (node.classList.contains("wide")) node.tabIndex = 0;
    article.append(node);
  }
  portable = payload(article);
  if (key === 7 || failed) portable.text = note().body;
  if (mode === "markdown") {
    article.replaceChildren(...blocks.map(block=> {
      const span = element("span",block.source);
      span.tabIndex = -1;
      return span;
    }));
  } else if (failed) {
    const warning = element("p","Preview unavailable. Showing original Markdown.","warning");
    warning.setAttribute("role","alert");
    article.prepend(warning);
  }
  article.className = mode;
  for (const name of ["preview","markdown"]) $("#"+name).setAttribute("aria-pressed",mode===name);
  outline.disabled = !toc.children.length;
  expand(!outline.disabled && (layout==="B" || layout==="A" && !toc.hidden));
  restore(mark);
  track();
  if (mode === "preview") stop = render(jobs, simulation(), preserve);
}
for (const name of ["preview","markdown"]) $("#"+name).onclick = ()=>{
  if (name === mode) return;
  mode = name;
  load(position());
};
function choose(value, mark) {
  layout = document.body.dataset.layout = value;
  for (const button of $("#layouts").children) button.setAttribute("aria-pressed",button.dataset.layout===layout);
  expand(layout==="B");
  load(mark);
}
for (const button of $("#layouts").children) button.onclick = ()=>choose(button.dataset.layout,position());
fixture.onchange = () => {
  saved.set(key,position());
  key = +fixture.value;
  mode = "preview";
  load(saved.get(key));
};
$("#simulate").onchange = ()=>load(position());
function appearance() {
  document.body.dataset.theme = $("#theme").value;
  document.body.dataset.accent = $("#accent").value;
}
$("#theme").onchange = $("#accent").onchange = appearance;
$("#reset").onclick = () => {
  document.querySelectorAll("select").forEach(s=>s.selectedIndex=0);
  key = 0;
  mode = "preview";
  saved.clear();
  mock.clipboard = null;
  mock.launches.length = 0;
  appearance();
  choose("B");
};
$("#reset").click();
