import {
  alignPull,
  region,
  warp,
  type Axis,
  type Point,
  type Warp,
} from "../state/scene";
import type { Editor } from "../state/editor";
import { axes, bendPlane, radians } from "../warp/maps";
import { unit } from "../warp/regions";
import { element, menu, slider } from "./controls";

export const regions = {
  whole: "Whole head",
  band: "Height band",
  sphere: "Sphere",
  "half-space": "One side",
};
const directions = ["Across", "Height", "Depth"];
const axisNames = { x: "Left to right", y: "Up and down", z: "Front to back" };
export type Live = (guide?: Point, offset?: number) => void;
const up: Point = [0, 1, 0];
const normal = (i: number): Point => [
  Number(i === 0),
  Number(i === 1),
  Number(i === 2),
];

function controls(parent: HTMLElement, w: Warp, editor: Editor, live: Live) {
  function add(
    label: string,
    n: number,
    initial: number,
    min: number,
    max: number,
    set: (value: number) => void,
    unit = "cm",
    guide?: Point,
  ) {
    slider(parent, label, n, {
      min,
      max,
      initial,
      unit,
      step: unit === "%" || unit === "°" ? 1 : 0.1,
      input(value) {
        editor.begin();
        set(value);
        if (w.type === "drag") alignPull(w);
        live(guide, value);
      },
      finish: editor.commit,
    });
  }
  function point(
    p: Point,
    defaults: Point,
    indices = [0, 1, 2],
    prefix = "Centre",
  ) {
    for (const i of indices) {
      const label = prefix + " " + directions[i].toLowerCase();
      add(
        label,
        p[i],
        defaults[i],
        Math.min(-20, p[i]),
        Math.max(20, p[i]),
        (v) => (p[i] = v),
        "cm",
        i === 1 ? up : undefined,
      );
    }
  }
  function orientation(v: Point) {
    // Horizontal bearing around the head, then elevation from that plane.
    const [x, y, z] = unit(v);
    let angle = Math.atan2(z, x),
      tilt = Math.asin(y);
    function set() {
      v.splice(
        0,
        3,
        Math.cos(tilt) * Math.cos(angle),
        Math.sin(tilt),
        Math.cos(tilt) * Math.sin(angle),
      );
    }
    add(
      "Direction",
      (angle * 180) / Math.PI,
      0,
      -180,
      180,
      (n) => {
        angle = radians(n);
        set();
      },
      "°",
    );
    add(
      "Tilt",
      (tilt * 180) / Math.PI,
      0,
      -90,
      90,
      (n) => {
        tilt = radians(n);
        set();
      },
      "°",
    );
  }

  return { parent, editor, add, point, orientation };
}

type Fields = ReturnType<typeof controls>;

export function settings(
  parent: HTMLElement,
  w: Warp,
  editor: Editor,
  live: Live,
) {
  const fields = controls(parent, w, editor, live);
  const { add, point } = fields;
  const fallback = warp({ type: w.type });
  add(
    "Strength",
    100 * w.strength,
    50,
    -100,
    100,
    (n) => (w.strength = n / 100),
    "%",
  );
  if (w.type === "twist" || w.type === "bend") {
    menu(parent, "Axis", axisNames, w.axis, (value) =>
      editor.change(() => (w.axis = value as Axis)),
    );
    add(
      "Angle",
      w.angle,
      w.type === "twist" ? 75 : 57,
      0,
      w.type === "twist" ? 120 : 70,
      (n) => (w.angle = n),
      "°",
    );
  }
  if (w.type === "ripple") {
    add("Wave width", w.amplitude, 4, 0, 8, (n) => (w.amplitude = n));
    add("Spacing", w.wavelength, 11, 4, 60, (n) => (w.wavelength = n));
    add("Phase", w.phase, 35, -360, 360, (n) => (w.phase = n), "°");
  }
  if (w.type === "twist" || w.type === "ripple") envelope(w, fields);
  if (w.type === "twist" && fallback.type === "twist") {
    point(
      w.pivot,
      fallback.pivot,
      [0, 1, 2].filter((i) => i !== axes[w.axis]),
      "Pivot",
    );
  }
  if (w.type === "bend" && fallback.type === "bend") {
    add("Bend radius", w.radius, 15, 4, 80, (n) => (w.radius = n));
    point(w.pivot, fallback.pivot, [bendPlane(w.axis)[1]], "Pivot");
  }
  if (w.type === "slice") {
    add("Slide", w.offset, 9, 0, 18, (n) => (w.offset = n));
    add("Height", w.height, -1, -40, 40, (n) => (w.height = n), "cm", up);
    add("Thickness", w.thickness, 3, 0, 40, (n) => (w.thickness = n));
    add("Softness", w.softness, 3.5, 1, 30, (n) => (w.softness = n));
  }
  if (w.type === "bulge" && fallback.type === "bulge") {
    add(
      "Fullness",
      100 * w.amount,
      90,
      0,
      95,
      (n) => (w.amount = n / 100),
      "%",
    );
    add("Size", w.radius, 10.5, 1, 30, (n) => (w.radius = n));
    point(w.center, fallback.center);
    parent.append(element("p", "hint", "Use negative strength to pinch."));
  }
  if (w.type === "drag") dragSettings(w, fields);
  where(w, fields);
}

function envelope(
  w: Extract<Warp, { type: "twist" | "ripple" }>,
  { parent, editor, add }: Fields,
) {
  const fallback = warp({ type: w.type });
  if (!("bottom" in fallback)) return;
  const forward = w.bottom < w.top;
  const plane = w.type === "twist" ? normal(axes[w.axis]) : up;
  const [low, high] = forward
    ? (["bottom", "top"] as const)
    : (["top", "bottom"] as const);
  const names =
    w.type === "ripple"
      ? forward
        ? ["Starts at", "Full at"]
        : ["Full at", "Starts at"]
      : ["Band bottom", "Band top"];
  add(
    names[0],
    w[low],
    Math.min(fallback.bottom, fallback.top),
    -40,
    w[high] - 2,
    (n) => (w[low] = n),
    "cm",
    plane,
  );
  add(
    names[1],
    w[high],
    Math.max(fallback.bottom, fallback.top),
    w[low] + 2,
    40,
    (n) => (w[high] = n),
    "cm",
    plane,
  );
  if (w.type === "ripple")
    menu(
      parent,
      "Wave grows",
      { down: "Downwards", up: "Upwards" },
      forward ? "up" : "down",
      () =>
        editor.change(() => {
          [w.top, w.bottom] = [w.bottom, w.top];
        }),
    );
}

function dragSettings(
  w: Extract<Warp, { type: "drag" }>,
  { add, point, orientation }: Fields,
) {
  const fallback = warp({ type: "drag" });
  const linked = w.pullDepth !== undefined;
  if (fallback.type !== "drag") return;
  add("Size", w.radius, 4.5, 1, 30, (n) => (w.radius = n));
  if (w.pullDepth !== undefined && w.region.type === "sphere") {
    const floor = Math.max(0.5, 1.75 * Math.abs(w.distance * w.strength));
    add(
      "Depth",
      w.region.radius,
      w.radius,
      floor,
      Math.max(40, w.region.radius + 1),
      (n) => (w.pullDepth = n),
    );
  }
  add(
    "Distance",
    w.distance,
    linked ? 0 : 11,
    0,
    Math.max(18, w.distance),
    (n) => (w.distance = n),
  );
  orientation(w.direction);
  point(w.center, fallback.center, undefined, "Grab");
}

function where(w: Warp, { parent, editor, add, orientation, point }: Fields) {
  const linked = w.type === "drag" && w.pullDepth !== undefined;
  parent.append(element("hr"));
  const mask = w.region;
  menu(
    parent,
    "Where",
    linked ? { linked: "Sphere · linked", ...regions } : regions,
    linked ? "linked" : mask.type,
    (type) =>
      editor.change(() => {
        if (w.type === "drag") delete w.pullDepth;
        if (w.region.type !== type) w.region = region({ type });
      }),
  );
  if (linked) {
    parent.append(
      element(
        "p",
        "hint",
        "The sphere follows the pull. Depth sets its soft edge. Choose another region to unlink.",
      ),
    );
    return;
  }
  if (mask.type === "whole") return;
  if (mask.type === "band") {
    add(
      "Lower edge",
      mask.bottom,
      -10,
      -40,
      mask.top - 0.1,
      (n) => (mask.bottom = n),
      "cm",
      up,
    );
    add(
      "Upper edge",
      mask.top,
      0,
      mask.bottom + 0.1,
      40,
      (n) => (mask.top = n),
      "cm",
      up,
    );
  }
  if (mask.type === "sphere") {
    add(
      "Radius",
      mask.radius,
      6,
      0.5,
      Math.max(40, mask.radius),
      (n) => (mask.radius = n),
    );
    point(mask.center, [0, 0, 0], undefined, "Sphere");
  }
  if (mask.type === "half-space") {
    orientation(mask.normal);
    add(
      "Boundary",
      mask.offset,
      0,
      -40,
      40,
      (n) => (mask.offset = n),
      "cm",
      unit(mask.normal),
    );
  }
  add(
    "Edge softness",
    mask.softness,
    2,
    0.25,
    Math.max(40, mask.softness),
    (n) => (mask.softness = n),
  );
  add("Edge wobble", mask.noise?.amplitude ?? 0, 0, 0, 4, (n) => {
    mask.noise = { seed: 1, wavelength: 10, ...mask.noise, amplitude: n };
  });
  const noise = mask.noise;
  if (noise && noise.amplitude > 0) {
    add(
      "Wobble size",
      noise.wavelength,
      10,
      4,
      80,
      (n) => (noise.wavelength = n),
    );
    const shuffle = element("button", "shuffle", "Change wobble pattern");
    shuffle.onclick = () =>
      editor.change(() => (noise.seed = (noise.seed + 1) % 2147483648));
    parent.append(shuffle);
  }
}
