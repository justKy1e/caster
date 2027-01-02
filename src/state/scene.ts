// All scene data is JSON. Distances are centimetres and angles are degrees.
// Download resolution and the stats overlay remain device/query preferences.
export type Point = [number, number, number];
export type Axis = "x" | "y" | "z";
export type HeadId = "napoleon" | "womans-head";
export type Camera =
  number | "eyes" | "lips" | { position: Point; target: Point };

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
  drag: { center: Point; direction: Point; distance: number; radius: number };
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
  [K in Operator]: { type: K; strength: number } & Settings[K];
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

export function warp(value: unknown): Warp {
  const f = fields(value);
  const { type } = f;
  const read = (name: string, fallback: number, lo: number, hi: number) =>
    range(f[name] ?? fallback, name, lo, hi);
  const strength = read("strength", 0.5, -1, 1);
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
        strength,
        angle: read("angle", 75, 0, 120),
        ...band(-9, 6),
        axis: axis(f.axis ?? "y"),
        pivot: point(f.pivot ?? [0, -1.5, -8.5], "pivot"),
      };
    case "ripple":
      return {
        type,
        strength,
        amplitude: read("amplitude", 4, 0, 8),
        wavelength: read("wavelength", 11, 4, 60),
        phase: read("phase", 35, -360, 360),
        ...band(9, -5),
      };
    case "drag": {
      const direction = point(f.direction ?? [1, 0, 0], "direction");
      if (Math.hypot(...direction) < 1e-6)
        throw new Error("Drag needs a non-zero direction.");
      return {
        type,
        strength,
        direction,
        center: point(f.center ?? [0, -4, 2.5], "center"),
        distance: read("distance", 11, 0, 18),
        radius: read("radius", 4.5, 1, 30),
      };
    }
    case "bend":
      return {
        type,
        strength,
        angle: read("angle", 57, 0, 70),
        radius: read("radius", 15, 4, 80),
        axis: axis(f.axis ?? "z"),
        pivot: point(f.pivot ?? [0, -3, -8.5], "pivot"),
      };
    case "bulge":
      return {
        type,
        strength,
        center: point(f.center ?? [-2, 0, -2.5], "center"),
        amount: read("amount", 0.9, 0, 0.95),
        radius: read("radius", 10.5, 1, 30),
      };
    case "slice":
      return {
        type,
        strength,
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

function stack(value: unknown) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 8)
    throw new Error("Use an array of up to eight warps per stack.");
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
    raw = JSON.parse(decodeURIComponent(hash.replace(/^#/, "")) || "{}");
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
export function activeWarps(scene: SceneState) {
  return [...scene.headWarps[scene.head], ...scene.warps].filter(
    (w) => w.strength !== 0,
  );
}
