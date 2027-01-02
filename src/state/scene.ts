import studies from "./studies.json";

// All scene data is JSON. Distances are centimetres and angles are degrees.
// Download resolution and the stats overlay remain device/query preferences.
export type Point = [number, number, number];
export type Axis = "x" | "y" | "z";
export type HeadId = "napoleon" | "womans-head";
export type Camera =
  number | "eyes" | "lips" | { position: Point; target: Point };

export type EdgeNoise = { seed: number; amplitude: number; wavelength: number };
export type Region =
  | { type: "whole" }
  | ({ softness: number; noise?: EdgeNoise } & (
      | { type: "band"; bottom: number; top: number }
      | { type: "sphere"; center: Point; radius: number }
      | { type: "half-space"; normal: Point; offset: number }
    ));

type Settings = {
  twist: {
    angle: number;
    bottom: number;
    top: number;
    axis: Axis;
    pivot: Point;
  };
  ripple: {
    amplitude: number;
    wavelength: number;
    phase: number;
    bottom: number;
    top: number;
  };
  drag: {
    pullDepth?: number;
    center: Point;
    direction: Point;
    distance: number;
    radius: number;
  };
  bend: { angle: number; radius: number; axis: Axis; pivot: Point };
  bulge: { center: Point; radius: number; amount: number };
  slice: {
    height: number;
    thickness: number;
    softness: number;
    offset: number;
  };
};
export type Operator = keyof Settings;
export type Warp = {
  [K in Operator]: {
    type: K;
    disabled?: boolean;
    strength: number;
    region: Region;
  } & Settings[K];
}[Operator];
export type SceneState = {
  v: 1;
  head: HeadId;
  camera: Camera;
  headWarps: Record<HeadId, Warp[]>;
  warps: Warp[];
};

type Fields = Record<string, unknown>;
function fields(value: unknown): Fields {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Expected a JSON object.");
  return value as Fields;
}

function range(value: unknown, name: string, lo: number, hi: number) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < lo ||
    value > hi
  )
    throw new Error(`${name} must be between ${lo} and ${hi}.`);
  return value;
}

function point(value: unknown, name: string, limit = 40): Point {
  if (!Array.isArray(value) || value.length !== 3)
    throw new Error(`${name} needs three coordinates.`);
  return value.map((v) => range(v, name, -limit, limit)) as Point;
}

function axis(value: unknown): Axis {
  if (value === "x" || value === "y" || value === "z") return value;
  throw new Error("Use x, y or z for the axis.");
}

export function region(value: unknown, limit = 40): Region {
  if (value === undefined) return { type: "whole" };
  const f = fields(value);
  const { type } = f;
  if (type === "whole") return { type };
  const softness = range(f.softness ?? 2, "Region softness", 0.25, limit);
  const edge: { softness: number; noise?: EdgeNoise } = { softness };
  if (f.noise !== undefined) {
    const n = fields(f.noise);
    const seed = range(n.seed ?? 1, "Noise seed", 0, 2147483647);
    if (!Number.isInteger(seed))
      throw new Error("Noise seed must be an integer.");
    edge.noise = {
      seed,
      amplitude: range(n.amplitude ?? 0.4, "Noise amplitude", 0, 4),
      wavelength: range(n.wavelength ?? 10, "Noise wavelength", 4, 80),
    };
  }
  switch (type) {
    case "band": {
      const bottom = range(f.bottom ?? -10, "Band bottom", -40, 40);
      const top = range(f.top ?? 0, "Band top", -40, 40);
      if (top <= bottom)
        throw new Error("Region top must be above the bottom.");
      return { type, bottom, top, ...edge };
    }
    case "sphere":
      return {
        type,
        center: point(f.center ?? [0, 0, 0], "Sphere center", limit),
        radius: range(f.radius ?? 6, "Sphere radius", 0.5, limit),
        ...edge,
      };
    case "half-space": {
      const normal = point(f.normal ?? [1, 0, 0], "Plane normal");
      if (Math.hypot(...normal) < 1e-6)
        throw new Error("Use a nonzero normal.");
      return {
        type,
        normal,
        offset: range(f.offset ?? 0, "Plane offset", -40, 40),
        ...edge,
      };
    }
    default:
      throw new Error("Use whole, band, sphere or half-space for the region.");
  }
}

export function warp(value: unknown): Warp {
  const f = fields(value);
  const { type } = f;
  const read = (name: string, fallback: number, lo: number, hi: number) =>
    range(f[name] ?? fallback, name, lo, hi);
  const common = {
    ...(f.disabled === true ? { disabled: true } : {}),
    strength: read("strength", 0.5, -1, 1),
    region: region(
      type === "drag" && f.pullDepth !== undefined ? undefined : f.region,
      // An unlinked stroke may have crossed the whole viewport.
      type === "drag" ? 2e4 : 40,
    ),
  };
  function band(bottom: number, top: number) {
    const a = read("bottom", bottom, -40, 40),
      b = read("top", top, -40, 40);
    if (Math.abs(a - b) < 2)
      throw new Error("Band edges must be at least 2 cm apart.");
    return { bottom: a, top: b };
  }
  switch (type) {
    case "twist":
      return {
        type,
        ...common,
        angle: read("angle", 75, 0, 120),
        ...band(-9, 6),
        axis: axis(f.axis ?? "y"),
        pivot: point(f.pivot ?? [0, -1.5, -8.5], "pivot"),
      };
    case "ripple":
      return {
        type,
        ...common,
        amplitude: read("amplitude", 4, 0, 8),
        wavelength: read("wavelength", 11, 4, 60),
        phase: read("phase", 35, -360, 360),
        ...band(9, -5),
      };
    case "drag": {
      const direction = point(f.direction ?? [1, 0, 0], "direction");
      if (Math.hypot(...direction) < 1e-6)
        throw new Error("Drag needs a non-zero direction.");
      const isPull = f.pullDepth !== undefined;
      const drag: Drag = {
        type,
        ...common,
        direction,
        center: point(f.center ?? [0, -4, 2.5], "center", 1e4),
        distance: read("distance", 11, 0, 1e4),
        radius: read("radius", 4.5, 1, 30),
      };
      if (isPull) {
        drag.pullDepth = read("pullDepth", 4.5, 0.5, 1e4);
        alignPull(drag);
      }
      return drag;
    }
    case "bend":
      return {
        type,
        ...common,
        angle: read("angle", 57, 0, 70),
        radius: read("radius", 15, 4, 80),
        axis: axis(f.axis ?? "z"),
        pivot: point(f.pivot ?? [0, -3, -8.5], "pivot"),
      };
    case "bulge":
      return {
        type,
        ...common,
        center: point(f.center ?? [-2, 0, -2.5], "center"),
        amount: read("amount", 0.9, 0, 0.95),
        radius: read("radius", 10.5, 1, 30),
      };
    case "slice":
      return {
        type,
        ...common,
        height: read("height", -1, -40, 40),
        thickness: read("thickness", 3, 0, 40),
        softness: read("softness", 3.5, 1, 30),
        offset: read("offset", 9, 0, 18),
      };
    default:
      throw new Error(
        "Unknown warp. Use twist, ripple, drag, bend, bulge or slice.",
      );
  }
}

export type Drag = Extract<Warp, { type: "drag" }>;

// At c+d both the perpendicular weight and the sphere weight are exactly
// one. Keep the support wide enough to avoid a second copy at c.
export function alignPull(w: Drag) {
  if (w.pullDepth === undefined) return;
  const length = w.strength * w.distance;
  const scale = length / Math.hypot(...w.direction);
  const center = w.center.map((x, i) => x + w.direction[i] * scale) as Point;
  const radius = Math.max(w.pullDepth, 1.75 * Math.abs(length));
  w.region = { type: "sphere", center, radius, softness: radius };
}

export function makePull(center: Point, delta: Point, radius: number): Drag {
  const distance = Math.hypot(...delta);
  const direction: Point = distance
    ? (delta.map((v) => v / distance) as Point)
    : [1, 0, 0];
  const w: Drag = {
    type: "drag",
    strength: 1,
    region: { type: "whole" },
    direction,
    center,
    distance,
    radius,
    pullDepth: radius,
  };
  alignPull(w);
  return w;
}

export const stackLimit = 24;
function stack(value: unknown) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > stackLimit)
    throw new Error("Use an array of up to 24 warps per stack.");
  return value.map(warp);
}

function camera(value: unknown): Camera {
  if (value === "eyes" || value === "lips") return value;
  if (Number.isInteger(value)) return range(value, "Camera", 1, 7);
  const f = fields(value);
  const position = point(f.position, "Camera position", 1e4);
  const target = point(f.target, "Camera target", 1e4);
  if (position.every((v, i) => v === target[i]))
    throw new Error("Camera and target must differ.");
  return { position, target };
}

export function readScene(hash: string, queryHead = "napoleon"): SceneState {
  let raw: unknown;
  try {
    const key = decodeURIComponent(hash.replace(/^#/, ""));
    raw = Object.hasOwn(studies, key)
      ? studies[key as keyof typeof studies]
      : JSON.parse(key || "{}");
  } catch {
    throw new Error("The URL fragment must contain a JSON scene.");
  }
  const f = fields(raw);
  if (f.v !== undefined && f.v !== 1)
    throw new Error("Unsupported scene version.");
  const head = f.head ?? queryHead;
  if (head !== "napoleon" && head !== "womans-head")
    throw new Error("Use napoleon or womans-head.");
  const local = fields(f.headWarps ?? {});
  return {
    v: 1,
    head,
    camera: camera(f.camera ?? 1),
    headWarps: {
      napoleon: stack(local.napoleon),
      "womans-head": stack(local["womans-head"]),
    },
    warps: stack(f.warps),
  };
}

export function sceneHash(scene: SceneState) {
  return "#" + encodeURIComponent(JSON.stringify(scene));
}

// Lists are in sculpting order. Sampling has to undo the last operation first.
export function orderedWarps(scene: SceneState) {
  return [...scene.headWarps[scene.head], ...scene.warps].map((w) =>
    w.disabled ? { ...w, strength: 0 } : w,
  );
}

export function activeWarps(scene: SceneState) {
  return orderedWarps(scene).filter((w) => w.strength !== 0);
}

export type StackId = HeadId | "global";

export function stackOf(scene: SceneState, id: StackId) {
  return id === "global" ? scene.warps : scene.headWarps[id];
}

// Preserve every other stack, including the head currently out of view.
export function moveWarp(
  scene: SceneState,
  id: StackId,
  from: number,
  to: number,
): SceneState {
  const stack = [...stackOf(scene, id)];
  if (
    ![from, to].every((i) => Number.isInteger(i) && i >= 0 && i < stack.length)
  )
    throw new Error("Choose a position in this stack.");
  stack.splice(to, 0, ...stack.splice(from, 1));
  return id === "global"
    ? { ...scene, warps: stack }
    : { ...scene, headWarps: { ...scene.headWarps, [id]: stack } };
}
