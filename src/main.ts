import "./ui/shell.css";
import { isPanelShortcut } from "./ui/panel";
const button = document.querySelector("button")!;
const panel = document.querySelector<HTMLElement>("#panel")!;
function togglePanel() {
  panel.hidden = !panel.hidden;
  const label = panel.hidden ? "Show panel" : "Hide panel";
  button.setAttribute("aria-expanded", String(!panel.hidden));
  button.setAttribute("aria-label", label);
  button.title = label + " (H)";
}
button.addEventListener("click", togglePanel);
window.addEventListener("keydown", (event) => {
  if (isPanelShortcut(event)) togglePanel();
});
const canvas = document.querySelector("canvas")!;
const gl = canvas.getContext("webgl2", { alpha: true });
if (!gl || !gl.getParameter(gl.MAX_3D_TEXTURE_SIZE)) {
  document.querySelector<HTMLElement>("[role=alert]")!.hidden = false;
} else {
  new ResizeObserver(() => {
    canvas.width = Math.round(canvas.clientWidth * devicePixelRatio);
    canvas.height = Math.round(canvas.clientHeight * devicePixelRatio);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }).observe(canvas);
}
