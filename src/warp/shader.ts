import library from "../../shaders/warp.glsl?raw";
import { axes, bendPlane, radians } from "./maps";
import { phases, unit } from "./regions";
import type { Point, Warp, Region } from "../state/scene";

// Specialise the small, fixed stack when its hash changes. Only finite numbers
// and fixed function names can reach GLSL. There is no per-sample dispatch.
function scalar(n: number) {
  if (!Number.isFinite(n)) throw new Error("Non-finite warp parameter.");
  return n.toExponential(9);
}
const vector = (p: Point) => "vec3(" + p.map(scalar).join(",") + ")";

function maskExpression(r: Exclude<Region, { type: "whole" }>) {
  const n = r.noise;
  const noise = n
    ? `edgeNoise(p,${vector(phases(n.seed))},${scalar((2 * Math.PI) / (Math.sqrt(5) * n.wavelength))},${scalar(n.amplitude)})`
    : "0.0";
  const width = scalar(r.softness);
  switch (r.type) {
    case "band":
      return `heightMask(p.y+${noise},${scalar(r.bottom)},${scalar(r.top)},${width})`;
    case "sphere":
      return `ramp(0.0,${width},${scalar(r.radius)}-length(p-${vector(r.center)})+${noise})`;
    case "half-space":
      return `ramp(0.0,${width},dot(p,${vector(unit(r.normal))})-(${scalar(r.offset)})+${noise})`;
  }
}

function call(w: Warp) {
  // Scale the parameter (in particular the twist angle) at this stage's
  // input point. Interpolating the rotated positions would shorten radii.
  const scale = (n: number) =>
    w.region.type === "whole"
      ? scalar(w.strength * n)
      : `${scalar(w.strength * n)}*${maskExpression(w.region)}`;
  switch (w.type) {
    case "twist":
      return `twist(p,${axes[w.axis]},${vector(w.pivot)},${scalar(w.bottom)},${scalar(w.top)},${scale(radians(w.angle))})`;
    case "ripple":
      return `ripple(p,${scale(w.amplitude)},${scalar((2 * Math.PI) / w.wavelength)},${scalar(radians(w.phase))},${scalar(w.bottom)},${scalar(w.top)})`;
    case "drag":
      return `drag(p,${vector(w.center)},${vector(unit(w.direction))},${scale(w.distance)},${scalar(w.radius)})`;
    case "bend": {
      const [i, j] = bendPlane(w.axis);
      return `bend(p,${i},${j},${scalar(w.pivot[j])},${scalar(w.radius)},${scalar(radians(w.angle))},${scale(1)})`;
    }
    case "bulge":
      return `bulge(p,${vector(w.center)},${scale(w.amount)},${scalar(w.radius)})`;
    case "slice":
      return `sliceOffset(p,${scale(w.offset)},${scalar(w.height)},${scalar(w.thickness / 2)},${scalar(w.softness)})`;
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
