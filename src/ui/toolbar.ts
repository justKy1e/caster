import type { Editor } from "../state/editor";
import { slider } from "./controls";
import { presetName } from "./stacks";

const byId = (id: string) =>
  document.querySelector<HTMLButtonElement>("#" + id)!;

export function toolbar(
  editor: Editor,
  actions: {
    tool: (pull: boolean) => void;
    resize: () => void;
    cancel: () => void;
    save: (name: string) => Promise<void>;
    message: (text: string) => void;
  },
) {
  const undo = byId("undo"),
    redo = byId("redo"),
    save = byId("save");
  const orbit = byId("orbit"),
    pull = byId("pull");
  const brush = document.querySelector<HTMLElement>("#brush")!;
  const { scene } = editor;
  function step(back: boolean) {
    actions.cancel();
    if (back) editor.undo();
    else editor.redo();
  }
  undo.onclick = () => step(true);
  redo.onclick = () => step(false);
  byId("copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      actions.message("Link copied");
    } catch {
      actions.message("Copy the address bar link to share this view.");
    }
  };
  let saving = false,
    available = false;
  function update(ready: boolean) {
    undo.disabled = !editor.canUndo;
    redo.disabled = !editor.canRedo;
    available = ready;
    save.disabled = !ready || saving;
  }
  save.onclick = async () => {
    saving = save.disabled = true;
    actions.message("Rendering PNG…");
    try {
      await actions.save(scene.head + "-" + presetName(scene));
      actions.message("Saved at 2×");
    } catch (error) {
      actions.message((error as Error).message);
    } finally {
      saving = false;
      update(available);
    }
  };

  let size = 4.5;
  const setSize = (n: number) => {
    size = n;
    actions.resize();
  };
  const display = slider(brush, "Brush size", size, {
    min: 1,
    max: 15,
    initial: 4.5,
    unit: "cm",
    input: setSize,
    finish: () => {},
  });
  function choose(on: boolean) {
    actions.tool(on);
    brush.hidden = !on;
    orbit.setAttribute("aria-pressed", String(!on));
    pull.setAttribute("aria-pressed", String(on));
    document.querySelector("#gesture")!.textContent = on
      ? "Drag to pull"
      : "Drag to orbit";
    document.querySelector("#secondary")!.textContent = on
      ? "Right-drag to orbit"
      : "Shift + drag to pan";
    document.querySelector("#two")!.textContent = on
      ? "Two fingers to orbit"
      : "Two fingers to pan";
  }
  orbit.onclick = () => choose(false);
  pull.onclick = () => choose(true);
  window.addEventListener("keydown", (e) => {
    if (
      e.altKey ||
      (e.target instanceof HTMLInputElement && e.target.type === "number")
    )
      return;
    const key = e.key.toLowerCase();
    if (key === "z") {
      e.preventDefault();
      step(!e.shiftKey);
      return;
    }
    if (e.ctrlKey || e.metaKey) return;
    if (key === "escape") actions.cancel();
    if (key === "v" || key === "g") choose(key === "g");
    if (key === "e" && !e.repeat) save.click();
    if (key === "[" || key === "]") {
      if (brush.hidden) choose(true);
      setSize(Math.min(15, Math.max(1, size + (key === "]" ? 0.5 : -0.5))));
      display(size);
    }
  });
  return { update, size: () => size };
}
