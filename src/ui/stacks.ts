import {
  moveWarp,
  type SceneState,
  type StackId,
  type Warp,
} from "../state/scene";

const names = {
  twist: "Twist",
  ripple: "Ripple",
  bend: "Bend",
  drag: "Drag",
  bulge: "Bulge",
  slice: "Slice offset",
};
const regions = {
  whole: "Whole head",
  band: "Height band",
  sphere: "Sphere",
  "half-space": "Half-space",
};

function label(warp: Warp) {
  return warp.type === "bulge" && warp.strength < 0
    ? "Pinch"
    : names[warp.type];
}

function operator(w: Warp) {
  const row = document.createElement("li");
  const name = document.createElement("div");
  name.textContent = label(w);
  const detail = document.createElement("span");
  const strength = w.type === "bulge" ? Math.abs(w.strength) : w.strength;
  const amount =
    strength === 0 ? "Off" : Number((strength * 100).toFixed(2)) + "%";
  detail.textContent = regions[w.region.type] + " · " + amount;
  name.append(detail);
  row.append(name);
  return row;
}

function arrow(w: Warp, up: boolean, disabled: boolean, click: () => void) {
  const button = document.createElement("button");
  button.type = "button";
  button.title = "Move " + label(w) + (up ? " up" : " down");
  button.setAttribute("aria-label", button.title);
  button.disabled = disabled;
  const path = up ? "M5 12l5-5 5 5" : "M5 8l5 5 5-5";
  button.innerHTML = `<svg aria-hidden="true" viewBox="0 0 20 20"><path d="${path}"/></svg>`;
  button.addEventListener("click", click);
  return button;
}

export function showStacks(
  scene: SceneState,
  change: (next: SceneState) => void,
) {
  const section = document.querySelector<HTMLElement>("#stacks")!;
  section.replaceChildren();
  function list(id: StackId, warps: Warp[]) {
    if (!warps.length) return;
    const title = document.createElement("h2");
    title.textContent = id === "global" ? "Global stack" : "Head stack";
    const rows = document.createElement("ol");
    rows.id = "stack-" + id;
    section.append(title, rows);

    function move(from: number, to: number) {
      change(moveWarp(scene, id, from, to));
      // Keep focus on the moved row, reversing direction at the ends.
      const buttons = document
        .getElementById(rows.id)!
        .children[to].querySelectorAll("button");
      const [primary, other] = from > to ? buttons : [buttons[1], buttons[0]];
      (primary.disabled ? other : primary).focus();
    }
    warps.forEach((w, index) => {
      const row = operator(w);
      if (warps.length > 1)
        row.append(
          arrow(w, true, index === 0, () => move(index, index - 1)),
          arrow(w, false, index === warps.length - 1, () =>
            move(index, index + 1),
          ),
        );
      rows.append(row);
    });
  }
  list(scene.head, scene.headWarps[scene.head]);
  list("global", scene.warps);
  section.hidden = !section.childElementCount;
}
