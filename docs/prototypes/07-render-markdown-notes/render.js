import MarkdownIt from "markdown-it";

export function element(tag, text, cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

const md = MarkdownIt({html:false, maxNesting:32});
md.inline.ruler.before("escape","formula",(state, silent) => {
  const s = state.src.slice(state.pos);
  const match = s.match(/^\$\$\n([\s\S]+?)\n\$\$(?=\n|$)/)
    || s.match(/^\\\[([\s\S]+?)\\\]/)
    || s.match(/^\\\((.+?)\\\)/)
    || (!/\d/.test(state.src[state.pos-1]) && s.match(/^\$(?![\s\d$])([^$\n]*?[^\s$\n])\$(?!\d)/));
  if (!match) return false;
  if (!silent) {
    const token = state.push("formula","",0);
    token.content = match[1];
    token.markup = match[0];
  }
  state.pos += match[0].length;
  return true;
});

function external(value) {
  if (!/^https?:\/\/[^/]/i.test(value) || /[\s\\\x00-\x1f\x7f]/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.hostname && !url.username && !url.password;
  } catch { return false; }
}

function region(node, label) {
  node.tabIndex = 0;
  node.setAttribute("role","region");
  node.setAttribute("aria-label", label);
  node.classList.add("wide");
  return node;
}

const safe = new Set("h1 h2 h3 h4 h5 h6 p strong em s blockquote ul ol li table tr th td thead tbody".split(" "));
export function parse(body, fail) {
  const blocks = [];
  try {
    if (fail || new TextEncoder().encode(body).length > 2**21) throw Error();
    const lines = [0];
    for (const match of body.matchAll(/\n/g)) lines.push(match.index+1);
    const tokens = md.parse(body,{});
    for (let i=0; i<tokens.length;) {
      const first = tokens[i++];
      const head = first.type === "heading_open";
      const part = [first];
      if (first.nesting === 1) {
        while (part.at(-1).level || part.at(-1).nesting !== -1) part.push(tokens[i++]);
      }
      blocks.push({part, from:lines[first.map[0]], heading:head ? part[1].content : "", depth:head ? +first.tag[1] : 0});
    }
    blocks.forEach((item,i) => item.source = body.slice(i ? item.from : 0, blocks[i+1]?.from));
    return blocks;
  } catch {
    return [{failed:true, source:body}];
  }
}

export function preview(block, jobs, copy, open) {
  const root = element("div");
  let host = root;
  function add(tag, text, cls) {
    const child = element(tag,text,cls);
    host.append(child);
    return child;
  }
  function visit(token) {
    const {type,tag,content} = token;
    if (token.nesting === -1) { host = host.parentElement; return; }
    if (type === "inline") return token.children.forEach(visit);
    if (type === "text") {
      const check = host.closest("li") && !host.textContent && content.match(/^\[([ xX])\] /);
      if (check) {
        host.closest("li").classList.add("task");
        add("span", check[1] === " " ? "☐ " : "☑ ", "mark");
      }
      host.append(check ? content.slice(4) : content);
    } else if (type === "image") host.append(content);
    else if (type === "link_open") {
      const url = token.attrGet("href");
      host = external(url) ? add("button",null,"link") : add("span");
      if (host.tagName === "BUTTON") {
        host.title = url;
        host.onclick = () => open(url);
      }
    } else if (type === "hr") add("hr");
    else if (type.endsWith("break")) add("br");
    else if (type === "code_inline") add("code",content);
    else if (type === "formula") {
      const display = /^(?:\$\$|\\\[)/.test(token.markup);
      const target = add("span",token.markup,display ? "equation" : "inline");
      if (display) region(target,"Equation");
      jobs.push({target,language:"math",source:content,display});
    } else if (type === "fence" || type === "code_block") {
      const language = token.info.trim().split(/\s/)[0];
      const box = add("section",null,"listing");
      const bar = element("div",language || "Text","caption");
      const button = element("button","Copy code");
      button.onclick = () => copy(content);
      bar.append(button);
      const target = element("code",content);
      const pre = region(element("pre"),"Code");
      pre.append(target);
      box.append(bar, pre);
      if (["python","go","rust","sql","json","shell","mermaid"].includes(language))
        jobs.push({target,language,source:content});
    } else if (safe.has(tag)) host = add(tag);
    else throw Error(type);
  }
  block.part.forEach(visit);
  if (root.firstChild?.tagName === "TABLE") region(root,"Table");
  return root;
}

// Snapshot portable content before adding highlight spans, MathML or diagrams.
export function payload(article) {
  const html = article.cloneNode(true);
  html.querySelectorAll(".caption").forEach(node => node.remove());
  html.querySelectorAll(".link").forEach(node => node.replaceWith(node.textContent));
  html.querySelectorAll("*").forEach(node => {
    for (const attr of node.getAttributeNames()) node.removeAttribute(attr);
  });
  const plain = html.cloneNode(true);
  plain.querySelectorAll("li").forEach(li => {
    const list = li.parentElement;
    const prefix = list.tagName === "OL" ? [...list.children].indexOf(li)+1+". " : "• ";
    li.prepend((list.closest("li") ? "  " : "") + prefix);
  });
  plain.querySelectorAll("br").forEach(node => node.replaceWith("\n"));
  plain.querySelectorAll("tr").forEach(row => row.replaceWith([...row.children].map(c=>c.textContent).join("\t")+"\n"));
  plain.querySelectorAll("li,blockquote").forEach(node => node.append("\n"));
  plain.querySelectorAll("li > ul,li > ol").forEach(node => node.before("\n"));
  return {html, text:[...plain.children].map(c=>c.textContent).join("\n\n")};
}

function mount(result) {
  if (typeof result === "string") return document.createTextNode(result);
  const node = result.name === "span" ? element("span") :
    document.createElementNS("http://www.w3.org/1998/Math/MathML",result.name);
  for (const [k,v] of Object.entries(result.attrs)) node.setAttribute(k,v);
  node.append(...result.children.map(mount));
  return node;
}

function draw({flow,names,edges}) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
  const dx = flow ? 142 : 208;
  const x = i => dx * i + dx/2;
  const height = flow ? 68 : 60 + edges.length * 52;
  svg.setAttribute("width", dx*names.length);
  svg.setAttribute("height",height);
  svg.setAttribute("role","img");
  svg.setAttribute("aria-label", edges.map(e=>[names[e.a],names[e.b],e.label].join(" ")).join(", "));
  function add(tag,attrs,label) {
    const n = document.createElementNS(svg.namespaceURI,tag);
    for (const [key,value] of Object.entries(attrs)) n.setAttribute(key,value);
    if (label) n.textContent = label;
    svg.append(n);
  }
  names.forEach((name,i)=>{
    add("rect",{x:x(i)-50,y:14,rx:7,width:100,height:36});
    add("text",{x:x(i),y:37},name);
    if (!flow) add("path",{d:`M${x(i)} 50 V${height}`,"stroke-dasharray":"3 4"});
  });
  edges.forEach(({a,b,label,dashed},i)=>{
    const y = flow ? 32 : 90+i*52;
    const end = x(b)-(flow ? 50 : 0);
    const tip = end - Math.sign(b-a)*7;
    add("path",{d:`M${x(a)+(flow?50:0)} ${y} H${end}`,"stroke-dasharray":dashed?"4 3":"none"});
    add("path",{d:`M${tip} ${y-4} L${end} ${y} L${tip} ${y+4}`});
    if (label) add("text",{x:(x(a)+x(b))/2,y:y-9},label);
  });
  return svg;
}

export function render(jobs, simulation, preserve) {
  let stopped = false;
  const pool = [];
  const delayed = [];
  for (const job of jobs) {
    const diagram = job.language === "mermaid";
    if (diagram) {
      job.target.closest("section").querySelector(".caption").firstChild.data = "Mermaid · Drawing…";
      delayed.push(job);
    }
    job.target.dataset.state = "pending";
  }
  const queue = jobs.filter(j=>j.language !== "mermaid");
  function next(slot) {
    if (stopped || slot.job || !queue.length) return;
    const job = slot.job = queue.shift();
    const {target, language, source, display} = job;
    const diagram = language === "mermaid";
    const limit = diagram ? 16 : language === "math" ? 8 : 64;
    function finish(result, dead=false) {
      clearTimeout(slot.timer);
      if (dead) { slot.worker?.terminate(); slot.worker = null; }
      if (stopped) return;
      preserve(() => {
        if (diagram) target.closest("section").querySelector(".caption").firstChild.data =
          result ? "Mermaid" : "Mermaid · Source only";
        if (result) target.replaceChildren(diagram ? draw(result) : mount(result));
        target.dataset.state = result ? "ready" : "source";
      });
      slot.job = null;
      next(slot);
    }
    if (simulation === "Worker error" || new TextEncoder().encode(source).length > limit * 1024)
      return queueMicrotask(() => finish(null));
    slot.worker ??= new Worker("/worker.js",{type:"module"});
    slot.worker.onmessage = event => finish(event.data);
    slot.worker.onerror = () => finish(null,true);
    slot.timer = setTimeout(()=>finish(null,true),diagram ? 1000 : 200);
    slot.worker.postMessage({language,source,display});
  }
  for (let i=0;i<2;i++) { pool.push({}); next(pool[i]); }
  const delay = setTimeout(()=>{
    queue.push(...delayed);
    pool.forEach(next);
  },simulation === "Slow diagrams" ? 5000 : 300);
  return () => {
    stopped = true;
    clearTimeout(delay);
    pool.forEach(slot=>{clearTimeout(slot.timer);slot.worker?.terminate();});
  };
}
