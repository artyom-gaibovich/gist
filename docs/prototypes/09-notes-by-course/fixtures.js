// Fixed sequence, seed 09-v1. No random values or local clock.
const courses = ["CS101", "MATH204", "BIO210", "ART105", "HIST110"];
const prompts = [
  ["Summary", "Summarize the main conclusions in plain language."],
  ["Study guide", "Explain the key ideas with one worked example."],
  ["Practice questions", "Write three review questions and an answer key."],
  ["Concepts and common misconceptions", "Pair each concept with a misconception and a correction."],
];
const topics = [
  [
    ["Graph traversal and the cost of finding a path in a large, disconnected network", "Breadth-first search visits every neighbor before moving to the next level."],
    ["Sorting with a stable merge", "Equal keys keep their relative order when the merge favors the left run."],
    ["Memory and locality", "Adjacent reads reuse cache lines. Compare two traversal orders."],
    ["Building a search index", "Store the document identifiers for each term in a posting list."],
    ["Tree rotations", "A rotation changes depth while preserving the order of the keys."],
    ["The shortest path", "A queue processes unweighted paths in order of increasing distance."],
    ["Hash tables", "A collision does not imply that two keys are equal."],
  ],
  [
    ["Vector spaces", "A basis spans the space and has no redundant vectors."],
    ["Eigenvalues in context", "Each eigenvector keeps its direction up to a scalar multiple."],
    ["Linear maps", "The images of the basis vectors determine the entire map."],
    ["Least squares", "The residual is perpendicular to every column of the design matrix."],
    ["Orthogonal projection", "Project onto the subspace to minimize the distance to the input."],
    ["Rank and dimension", "Count pivot columns to find the dimension of the image."],
    ["A change of basis", "The coordinates change, but the geometric vector stays fixed."],
  ],
  [
    ["Cell signaling", "Receptor binding triggers a cascade inside the cell."],
    ["Membrane transport", "A concentration gradient can drive passive transport."],
    ["Population dynamics", "Resource availability places a limit on population growth."],
    ["Enzyme kinetics", "At high substrate concentration the active sites approach saturation."],
    ["The cell cycle", "Checkpoints prevent damaged DNA from passing to daughter cells."],
    ["Energy in ecosystems", "Only a fraction of the energy reaches the next trophic level."],
    ["Ecological succession", "Pioneer species change conditions for later communities."],
  ],
  [
    ["Light and shadow", "A cast shadow helps place an object on a surface."],
    ["Drawing in perspective", "Parallel edges converge towards a common vanishing point."],
    ["Color studies", "Complementary hues reinforce each other when placed side by side."],
    ["Reading a composition", "The strongest contrast draws the eye first."],
  ]
];
const code = n => String(n).padStart(3, "0");
const date = day => Date.UTC(2026, 11, day, 12);
const displayDate = ms => new Date(ms).toLocaleDateString("en-US", { timeZone: "UTC" });
const inScope = (row, selected) => !selected.length || selected.includes(row.course);
const byTime = (a,b) => a.created - b.created || a.id.localeCompare(b.id);

function library() {
  const sources = Array.from({length: 50}, (_, i) => {
    const group = i < 32 ? i % 4 : (i - 32) % 3;
    const week = i < 32 ? Math.floor(i / 4) : Math.floor((i - 32) / 3) + 8;
    const [topic, point] = topics[group][week % topics[group].length];
    const id = "T" + code(i+1);
    const title = [39,40].includes(i+1) ? "Лекция 1" : topic + (week >= topics[group].length ? " · Lab" : "");
    return {id, course:courses[group], title, created:date(-Math.floor(i/2)), topic, point,
      speech: id === "T008" ? "" : "Session " + id + ". " + point + " Today we will test this idea with a small example."};
  });
  const calls = [];
  function make(id, source, created, prompt, title, instruction = "") {
    return {id, source:source.id, label:source.title, course:source.course, created, prompt:prompt[0],
      title:title || prompt[0] + " · " + source.title, excerpt:source.point, instruction,
      question:"How would you explain " + source.topic.toLowerCase() + " using one concrete example?"};
  }
  const notes = Array.from({length:48}, (_, i) => {
    const n = i+1, group = (48-n) % 3, week = Math.floor((48-n)/3) % 14;
    const source = sources[[9,12].includes(n) ? 0 : week < 8 ? week*4 + group : 32 + (week-8)*3 + group];
    const prompt = prompts[n % 4];
    return make(n === 48 ? source.id : "N"+code(n),source,date(Math.ceil(n/3)+2),prompt,
      n === 48 ? "BFS in five steps" : n === 47 ? "Bases and independence" : n === 46 ? "How receptors work" :
      n === 45 ? "Stable sorting with a merge step that preserves the order of ties across partitions" :
      n % 5 ? source.topic.split(" and the cost")[0] + [" · Recap"," · Key ideas"," · Quiz"," · Pitfalls"][n%4] : "");
  });
  notes.push(make("N049",sources[0],date(19),prompts[1],"Traversal study guide"),
    make("N050",sources[0],date(20),prompts[2],"Graph search quiz"),
    make("N000",{title:"Port records",course:"HIST110",point:"Cargo ledgers show a shift in seasonal trade.",topic:"seasonal trade"},date(1),prompts[0],"Trade routes"),
    make("N099",{title:"Field recording",course:null,point:"Interview dates support the archive timeline.",topic:"oral history"},date(2),prompts[1],"HIST110 archive visit"));
  function lookup(id, selected) {
    return sources.find(row => row.id === id && inScope(row,selected));
  }
  function page(kind, {selected, oldest, page, size, term=""}) {
    const q = term.trim().toLowerCase();
    const rows = (kind === "notes" ? notes : sources)
      .filter(row => inScope(row, selected) && (!q || [row.title,row.course].some(value => value?.toLowerCase().includes(q))))
      .sort(byTime);
    if (!oldest) rows.reverse();
    const start = (page-1)*size, total = rows.length;
    return {rows:rows.slice(start,start+size), total, count:Math.ceil(total/size),
      range:total ? (start+1)+"–"+Math.min(start+size,total)+" of "+total : "0 of 0"};
  }
  function create(draft) {
    const source = lookup(draft.id,draft.selected);
    if (!source?.speech) return;
    const id = "J"+code(calls.length+1), prompt = prompts[draft.template];
    calls.push({id,source:source.id,speech:source.speech,prompt:prompt[1],instruction:draft.instruction});
    const note = make(id,source,date(21)+calls.length,prompt,undefined,draft.instruction);
    notes.push(note);
    return note;
  }
  return {notes,sources,calls,page,lookup,create};
}
