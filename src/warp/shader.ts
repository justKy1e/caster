import library from "../../shaders/warp.glsl?raw";
import { axes, bendPlane, radians, unit } from "./maps";
import type { Point, Warp } from "../state/scene";

// Specialise the small, fixed stack when its hash changes. Only finite numbers
// and fixed function names can reach GLSL. There is no per-sample dispatch.
function scalar(n: number) {
  if (!Number.isFinite(n)) throw new Error("Non-finite warp parameter.");
  return n.toExponential(9);
}
const vector = (p: Point) => "vec3(" + p.map(scalar).join(",") + ")";

function call(w: Warp) {
  const s = w.strength;
  switch (w.type) {
    case "twist":
      return `twist(p,${axes[w.axis]},${vector(w.pivot)},${scalar(w.bottom)},${scalar(w.top)},${scalar(s * radians(w.angle))})`;
    case "ripple":
      return `ripple(p,${scalar(s * w.amplitude)},${scalar((2 * Math.PI) / w.wavelength)},${scalar(radians(w.phase))},${scalar(w.bottom)},${scalar(w.top)})`;
    case "drag":
      return `drag(p,${vector(w.center)},${vector(unit(w.direction))},${scalar(s * w.distance)},${scalar(w.radius)})`;
    case "bend": {
      const [i, j] = bendPlane(w.axis);
      return `bend(p,${i},${j},${scalar(w.pivot[j])},${scalar(w.radius)},${scalar(radians(w.angle))},${scalar(s)})`;
    }
    case "bulge":
      return `bulge(p,${vector(w.center)},${scalar(s * w.amount)},${scalar(w.radius)})`;
    case "slice":
      return `sliceOffset(p,${scalar(s * w.offset)},${scalar(w.height)},${scalar(w.thickness / 2)},${scalar(w.softness)})`;
  }
}

export function warpShader(stack: Warp[]) {
  const steps = stack
    .filter((w) => w.strength !== 0)
    .reverse()
    .map((w) => "  p = " + call(w) + ";");
  return [
    ...(steps.length ? ["#define DISTORTED", library] : []),
    "vec3 inverseWarp(vec3 p) {",
    ...steps,
    "  return p;",
    "}",
  ].join("\n");
}
