const size = document.querySelector("#size");
const state = document.querySelector("#state");
function compare() {
  const section = document.querySelector("section");
  section.replaceChildren();
  for (const [layout,label] of [["A","Centered column"],["B","Side outline"],["C","Compact reader"]]) {
    const figure = document.createElement("figure");
    const caption = document.createElement("figcaption");
    caption.textContent = layout + " · " + label;
    const link = document.createElement("a");
    const image = new Image();
    image.alt = caption.textContent + " · " + size.value + " · " + state.selectedOptions[0].textContent;
    link.href = image.src = "screenshots/" + layout + "-" + size.value + "-" + state.value + ".png";
    link.append(image);
    figure.append(caption,link);
    section.append(figure);
  }
}
size.onchange = state.onchange = compare;
compare();
