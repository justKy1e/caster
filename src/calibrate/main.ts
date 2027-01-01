import "./style.css";
import { landmarks, landmarkFile, type Point } from "./landmarks";
import { loadScan } from "./scan";
import { createViewer } from "./viewer";

const canvas = document.querySelector("canvas")!;
const file = document.querySelector<HTMLInputElement>("#file")!;
const open = document.querySelector<HTMLButtonElement>("#open")!;
const change = document.querySelector<HTMLButtonElement>("#change")!;
const undo = document.querySelector<HTMLButtonElement>("#undo")!;
const download = document.querySelector<HTMLButtonElement>("#download")!;
const status = document.querySelector<HTMLElement>("#status")!;
const list = document.querySelector("ol")!;
const rows = landmarks.map(([, label]) => {
  const row = document.createElement("li");
  row.textContent = label;
  list.append(row);
  return row;
});

let scanName = "";
const points: Point[] = [];
let viewer: ReturnType<typeof createViewer>;

function update() {
  const count = points.length;
  viewer.showPoints(points);
  rows.forEach((row, i) => {
    row.classList.toggle("marked", i < count);
    row.setAttribute("aria-current", i === count ? "step" : "false");
  });
  document.querySelector("#count")!.textContent =
    count + " / " + landmarks.length;
  undo.disabled = count === 0;
  download.disabled = count !== landmarks.length;
  canvas.classList.toggle("picking", download.disabled);
  if (count < 2) {
    status.textContent =
      count === 0
        ? "Facing the head, start with the eye on your right."
        : "Now mark the eye on your left.";
  } else {
    status.textContent = download.disabled
      ? "Mark the " + landmarks[count][1].toLowerCase() + "."
      : `Download ${landmarkFile(scanName, points).name} and add it to scans/ on GitHub.`;
  }
}

function mark(point: Point | null) {
  if (file.disabled) return;
  if (!point) {
    status.textContent =
      "That click missed the scan. Try again on the surface.";
    return;
  }
  points.push(point);
  update();
}

async function chooseScan() {
  const selected = file.files?.[0];
  if (!selected) return;
  file.value = "";
  file.disabled = open.disabled = change.disabled = true;
  status.textContent = "Opening " + selected.name + "…";
  try {
    const scan = await loadScan(selected);
    document.querySelector<HTMLElement>("#empty")!.hidden = true;
    document.querySelector<HTMLElement>("#controls")!.hidden = false;
    change.hidden = false;
    scanName = selected.name;
    document.querySelector("#filename")!.textContent = scanName;
    points.length = 0;
    viewer.setScan(scan);
    update();
  } catch {
    status.textContent =
      "Could not open " +
      selected.name +
      ". Choose an extracted STL, OBJ, PLY or self-contained GLB with triangle faces.";
  } finally {
    file.disabled = open.disabled = change.disabled = false;
  }
}

function save() {
  const { name, json } = landmarkFile(scanName, points);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([json], { type: "application/json" }),
  );
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

try {
  viewer = createViewer(canvas, mark);
} catch {
  open.disabled = true;
  status.textContent =
    "Calibration needs WebGL2. Enable hardware acceleration or try another browser.";
}

open.onclick = change.onclick = () => file.click();
file.onchange = chooseScan;
undo.onclick = () => {
  points.pop();
  update();
};
document
  .querySelector("#frame")!
  .addEventListener("click", () => viewer.frame());
download.onclick = save;
window.addEventListener("keydown", (event) => {
  if (!scanName || event.altKey || event.shiftKey || event.repeat) return;
  if (event.key.toLowerCase() === "z") {
    event.preventDefault();
    undo.click();
  }
  if (event.key.toLowerCase() === "f" && !event.ctrlKey && !event.metaKey)
    viewer.frame();
});
