import type { HeadId } from "../state/scene";
import { views, type View } from "../render/camera";
import type { Head } from "../sdf/volume";
import { isPanelShortcut } from "./panel";

export function setupPanel() {
  const button = document.querySelector<HTMLButtonElement>("#toggle")!;
  const panel = document.querySelector("aside")!;
  function setHidden(hidden: boolean) {
    panel.hidden = hidden;
    const label = hidden ? "Show panel" : "Hide panel";
    button.setAttribute("aria-expanded", String(!hidden));
    button.setAttribute("aria-label", label);
    button.title = label + " (H)";
  }
  setHidden(matchMedia("(max-width: 700px)").matches);
  button.addEventListener("click", () => setHidden(!panel.hidden));
  window.addEventListener("keydown", (event) => {
    if (!(event.target instanceof HTMLInputElement) && isPanelShortcut(event))
      setHidden(!panel.hidden);
  });
}

export function showHeads(
  heads: Head[],
  current: Head,
  choose: (head: HeadId) => void,
) {
  const picker = document.querySelector<HTMLSelectElement>("#head")!;
  for (const head of heads) picker.add(new Option(head.name, head.id));

  picker.disabled = false;
  picker.addEventListener("change", () => {
    choose(picker.value as HeadId);
    picker.blur();
  });
  updateHead(current);
}
export function updateHead(current: Head) {
  document.querySelector<HTMLSelectElement>("#head")!.value = current.id;
  const { artist, date, medium, collection } = current.credit;
  document.querySelector("#artist")!.textContent =
    `${artist} · ${date} · ${medium}`;
  document.querySelector("#collection")!.textContent = collection;
  document.querySelector<HTMLAnchorElement>("#source a")!.href = current.source;
  document.querySelector<HTMLElement>("#source")!.hidden = false;
}

// A small box shows which plane faces the camera.
function viewIcon(yaw: number, pitch: number) {
  const offset = yaw ? (Math.abs(yaw) === 90 ? 10 : 6) : 0;
  const depth = pitch ? 6 : 0;
  const face = `M2 ${3 + depth}H${18 - offset}V17H2Z`;
  const side = offset
    ? `M${18 - offset} 3L18 5V15L${18 - offset} 17`
    : depth
      ? "M2 9L5 3H15L18 9"
      : "";
  return `<svg aria-hidden="true" viewBox="0 0 20 20"><g transform="translate(${yaw < 0 ? 20 : 0} ${pitch < 0 ? 20 : 0}) scale(${yaw < 0 ? -1 : 1} ${pitch < 0 ? -1 : 1})"><path d="${face}" fill="currentColor" fill-opacity=".18"/><path d="${side}"/></g></svg>`;
}

export function cameraButtons(select: (view: View | null) => void) {
  const buttons = new Map<View, HTMLButtonElement>();
  const frame = document.querySelector<HTMLButtonElement>("#frame")!;
  const list = document.querySelector("#views")!;
  views.forEach(([label, yaw, pitch], i) => {
    const button = document.createElement("button");
    button.setAttribute("aria-keyshortcuts", String(i + 1));
    button.innerHTML = `${viewIcon(yaw, pitch)}${label}<kbd aria-hidden="true">${i + 1}</kbd>`;
    list.append(button);
    buttons.set(i, button);
  });
  for (const detail of ["eyes", "lips"] as const) {
    buttons.set(
      detail,
      document.querySelector<HTMLButtonElement>(`[data-detail="${detail}"]`)!,
    );
  }

  function mark(view: View | null) {
    for (const [key, button] of buttons)
      button.setAttribute("aria-pressed", String(key === view));
  }
  function choose(view: View | null) {
    mark(view);
    select(view);
  }
  mark(0);
  for (const [key, button] of buttons) {
    button.disabled = false;
    button.addEventListener("click", () => choose(key));
  }
  frame.disabled = false;
  frame.addEventListener("click", () => choose(null));
  window.addEventListener("keydown", (e) => {
    if (
      e.altKey ||
      e.metaKey ||
      e.ctrlKey ||
      e.repeat ||
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLSelectElement
    )
      return;
    if (/^[1-7]$/.test(e.key)) choose(Number(e.key) - 1);
    if (e.key.toLowerCase() === "f") choose(null);
  });
  return mark;
}
