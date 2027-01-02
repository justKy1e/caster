import {
  moveWarp,
  readScene,
  stackLimit,
  stackOf,
  warp,
  makePull,
  type SceneState,
  type StackId,
  type Warp,
  type Operator,
} from "../state/scene";
import type { Editor } from "../state/editor";
import { settings, regions, type Live } from "./settings";
import { button, element } from "./controls";

const types: Record<Operator, [string, string]> = {
  twist: ["Twist", "M4 3c0 5 12 9 12 14M16 3c0 5-12 9-12 14M4 3h12M4 17h12"],
  ripple: ["Ripple", "M2 10q4-12 8 0t8 0M2 15q4-12 8 0t8 0"],
  drag: ["Drag", "M3 5v10l6-4v4l8-5-8-5v4Z"],
  bend: ["Bend", "M4 17Q2 6 14 3l3 4Q7 9 9 17Z"],
  bulge: [
    "Bulge / pinch",
    "M6 3Q0 10 6 17M14 3q6 7 0 14M6 10h8m-6-2-2 2 2 2m4-4 2 2-2 2",
  ],
  slice: ["Slice offset", "M3 4h10v4H3ZM7 12h10v4H7Z"],
};
function name(w: Warp) {
  if (w.type === "drag" && w.pullDepth !== undefined) return "Pull";
  if (w.type === "bulge") return w.strength < 0 ? "Pinch" : "Bulge";
  return types[w.type][0];
}

function study(key: string): Warp[] {
  if (key === "plain") return [];
  if (key === "soft-twist") return [warp({ type: "twist", angle: 36 })];
  if (key === "nose-pull")
    return [makePull([0, -3.8, 2.5], [3.8, 0.6, 0], 3.8)];
  return readScene("#" + key).warps;
}
export function presetName(scene: SceneState) {
  const local = scene.headWarps[scene.head];
  const hash = JSON.stringify(local.length ? local : scene.warps);
  if (!local.length || !scene.warps.length)
    for (const key of [
      "plain",
      "soft-twist",
      "ripple",
      "nose-pull",
      "half-slice",
    ])
      if (hash === JSON.stringify(study(key))) return key;
  return "custom";
}

export function distortionPanel(
  editor: Editor,
  live: Live,
  message: (text: string) => void,
) {
  const { scene } = editor;
  const section = document.querySelector<HTMLElement>("#stacks")!;
  const choices = document.querySelector<HTMLElement>("#choices")!;
  const shared = document.querySelector<HTMLInputElement>("#shared")!;
  const preset = document.querySelector<HTMLSelectElement>("#preset")!;
  const add = document.querySelector<HTMLButtonElement>("#add")!;
  let selected: { id: StackId; index: number } | undefined;
  function open(on: boolean) {
    choices.hidden = !on;
    add.setAttribute("aria-expanded", String(on));
    if (on) shared.checked = false;
  }
  add.onclick = () => open(!!choices.hidden);
  document.addEventListener("pointerdown", (e) => {
    if (
      e.target instanceof Node &&
      !choices.contains(e.target) &&
      !add.contains(e.target)
    )
      open(false);
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") open(false);
  });

  function select(id: StackId, index: number) {
    selected = { id, index };
  }
  function reset(key: string) {
    const local = study(key);
    selected = local.length ? { id: scene.head, index: 0 } : undefined;
    editor.change(() => {
      scene.warps = [];
      scene.headWarps[scene.head] = local;
      scene.camera = 1;
    });
  }
  preset.onchange = () => {
    reset(preset.value);
    preset.blur();
  };
  document.querySelector<HTMLButtonElement>("#reset")!.onclick = () =>
    reset("plain");

  for (const [type, [title, path]] of Object.entries(types)) {
    const b = button(title, path, () => {
      const id = shared.checked ? "global" : scene.head;
      const list = stackOf(scene, id);
      if (list.length >= stackLimit)
        return message(
          "This stack has 24 distortions. Delete one to add another.",
        );
      open(false);
      select(id, list.length);
      editor.change(() => list.push(warp({ type })));
      reveal();
    });
    b.append(title);
    document.querySelector("#types")!.append(b);
  }

  function entry(id: StackId, w: Warp, index: number) {
    const list = stackOf(scene, id);
    const row = element("li");
    const bar = element("div", "entry");
    const title = name(w);
    const expanded = selected?.id === id && selected.index === index;
    const toggle = button(
      (w.disabled ? "Enable " : "Disable ") + title,
      w.disabled
        ? "M2 2l16 16M4 5q-2 2-3 5 5 8 12 5M8 5q6-2 11 5l-3 3"
        : "M1 10Q10-2 19 10Q10 22 1 10ZM13 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
      () => {
        editor.change(() => {
          if (w.disabled) delete w.disabled;
          else w.disabled = true;
        });
      },
    );
    toggle.setAttribute("aria-pressed", String(!w.disabled));
    const expand = element("button", "expand");
    expand.setAttribute("aria-expanded", String(expanded));
    expand.setAttribute("aria-label", title);
    expand.innerHTML =
      '<svg viewBox="0 0 20 20"><path d="m8 5 5 5-5 5"/></svg>';
    const label = element("span", "", title);
    const amount = Number((w.strength * 100).toFixed(1));
    label.append(
      element(
        "small",
        "",
        regions[w.region.type] + " · " + (w.disabled ? "Off" : amount + "%"),
      ),
    );
    expand.append(label);
    expand.onclick = () => {
      selected = expanded ? undefined : { id, index };
      render();
      if (!expanded) reveal();
    };
    bar.append(expand, toggle);
    for (const step of [-1, 1]) {
      const to = index + step;
      const arrow = button(
        "Move " + title + (step < 0 ? " up" : " down"),
        step < 0 ? "M5 12l5-5 5 5" : "M5 8l5 5 5-5",
        () => {
          select(id, to);
          editor.change(() =>
            Object.assign(scene, moveWarp(scene, id, index, to)),
          );
          reveal();
        },
      );
      arrow.disabled = to < 0 || to >= list.length;
      bar.append(arrow);
    }
    const duplicate = button(
      "Duplicate " + title,
      "M7 7h10v10H7ZM4 13H3V3h10v1",
      () => {
        select(id, index + 1);
        editor.change(() => list.splice(index + 1, 0, structuredClone(w)));
        reveal();
      },
    );
    duplicate.disabled = list.length >= stackLimit;
    bar.append(
      duplicate,
      button(
        "Delete " + title,
        "M3 5h14M8 5V3h4v2M5 5l1 12h8l1-12M8.5 8v6m3-6v6",
        () => {
          if (selected?.id === id) {
            if (selected.index === index) selected = undefined;
            else if (selected.index > index) selected.index--;
          }
          editor.change(() => list.splice(index, 1));
        },
      ),
    );
    row.append(bar);
    if (expanded) {
      const body = element("div", "settings");
      settings(body, w, editor, live);
      row.append(body);
    }
    return row;
  }
  function reveal() {
    const row = section
      .querySelector(".expand[aria-expanded=true]")
      ?.closest("li");
    if (!row) return;
    const panel = section.closest("aside")!;
    const distort = section.closest("section")!;
    const bottom = row.getBoundingClientRect().bottom;
    // If scrolling is necessary on a tablet, bring the whole Distort
    // section into view when it fits. Avoid cutting the head picker in half.
    if (
      bottom > panel.getBoundingClientRect().bottom &&
      distort.clientHeight <= panel.clientHeight
    )
      distort.scrollIntoView({ block: "start" });
    else
      row.scrollIntoView({
        block: row.clientHeight > panel.clientHeight ? "start" : "nearest",
      });
  }
  function render() {
    preset.value = presetName(scene);
    section.replaceChildren();
    for (const id of [scene.head, "global"] as const) {
      const list = stackOf(scene, id);
      if (!list.length) continue;
      if (scene.warps.length)
        section.append(
          element("h3", "", id === "global" ? "Global stack" : "Head stack"),
        );
      const rows = element("ol");
      rows.id = "stack-" + id;
      list.forEach((w, i) => rows.append(entry(id, w, i)));
      section.append(rows);
    }
  }
  return { render, select, reveal };
}
