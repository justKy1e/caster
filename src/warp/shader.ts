import library from "../../shaders/warp.glsl?raw";
import { axes, bendPlane, radians } from "./maps";
import { phases, unit } from "./regions";
import { stackLimit, type Warp } from "../state/scene";

// std140 vec4 rows. Two stacks plus one run before/between/after regular
// operators fit in 4.6 KiB, well below WebGL2's minimum 16 KiB block size.
const capacity = stackLimit * 2;
const stride = 20;
const runBase = capacity * stride;

function pack(data: Float32Array, i: number, w: Warp) {
  const start = i * stride;
  const s = w.strength;
  switch (w.type) {
    case "twist":
      data.set([...w.pivot, s * radians(w.angle), w.bottom, w.top], start);
      break;
    case "ripple":
      data.set(
        [
          (2 * Math.PI) / w.wavelength,
          radians(w.phase),
          0,
          s * w.amplitude,
          w.bottom,
          w.top,
        ],
        start,
      );
      break;
    case "drag":
      data.set(
        [...w.center, s * w.distance, ...unit(w.direction), w.radius],
        start,
      );
      break;
    case "bend": {
      const angle = radians(w.angle);
      data.set(
        [
          w.pivot[bendPlane(w.axis)[1]],
          w.radius,
          w.radius * Math.sin(angle),
          s,
          Math.tan(angle),
        ],
        start,
      );
      break;
    }
    case "bulge":
      data.set([...w.center, s * w.amount, w.radius], start);
      break;
    case "slice":
      data.set([w.height, w.thickness / 2, w.softness, s * w.offset], start);
      break;
  }
  const r = w.region;
  if (r.type === "whole") return;
  const shape =
    r.type === "band"
      ? [r.bottom, r.top]
      : r.type === "sphere"
        ? [...r.center, r.radius]
        : [...unit(r.normal), r.offset];
  data.set(shape, start + 8);
  data[start + 12] = r.softness;
  if (r.noise) {
    data[start + 13] = r.noise.amplitude;
    data.set(
      [
        ...phases(r.noise.seed),
        (2 * Math.PI) / (Math.sqrt(5) * r.noise.wavelength),
      ],
      start + 16,
    );
  }
}

const grouped = (w: Warp) => w.type === "drag" && w.region.type === "sphere";

// Ordinary entries have static slots. Pack sphere drags after those, in
// inverse order. Appending a stroke changes only the [first,end) ranges.
export function warpData(stack: Warp[]) {
  const data = new Float32Array(runBase + 4 * (capacity + 1));
  let next = stack.filter((w) => !grouped(w)).length;
  let row = 0;
  data[runBase + 2] = Number(stack.some((w) => w.strength !== 0));
  for (const w of [...stack].reverse()) {
    if (grouped(w)) {
      const run = runBase + 4 * row;
      if (!data[run + 1]) data[run] = next;
      pack(data, next++, w);
      data[run + 1] = next;
    } else pack(data, row++, w);
  }
  return data;
}

function call(w: Warp) {
  const s =
    w.region.type === "whole"
      ? "op.a.w"
      : "op.a.w*" +
        {
          "half-space": "side",
          band: "band",
          sphere: "sphere",
        }[w.region.type] +
        "Weight(p,op)";
  switch (w.type) {
    case "twist":
      return `twist(p,${axes[w.axis]},op.a.xyz,op.b.x,op.b.y,${s})`;
    case "ripple":
      return `ripple(p,${s},op.a.x,op.a.y,op.b.x,op.b.y)`;
    case "drag":
      return `drag(p,op.a.xyz,op.b.xyz,${s},op.b.w)`;
    case "bend": {
      const [i, j] = bendPlane(w.axis);
      return `bend(p,${i},${j},op.a.x,op.a.y,op.a.z,op.b.x,${s})`;
    }
    case "bulge":
      return `bulge(p,op.a.xyz,${s},op.b.x)`;
    case "slice":
      return `sliceOffset(p,${s},op.a.x,op.a.y,op.a.z)`;
  }
}

// Specialise only the structure. The final sculpting slot always accepts
// pulls, even on an untouched head. A stroke never changes the source.
export function warpShader(stack: Warp[]) {
  const steps = [
    `struct Op { vec4 a, b, shape, edge, wave; };
layout(std140) uniform Distortions {
  Op ops[${capacity}];
  vec4 runs[${capacity + 1}];
};
#define warped (runs[0].z > 0.0)`,
    library,
    "vec3 inverseWarp(vec3 p) {",
    "  if (!warped) return p;",
    "  p = pulls(p,runs[0].xy);",
  ];
  let row = 0,
    run = true;
  for (const w of [...stack].reverse()) {
    if (grouped(w)) {
      if (!run) steps.push(`  p = pulls(p,runs[${row}].xy);`);
      run = true;
    } else {
      steps.push(`  { Op op = ops[${row++}]; p = ${call(w)}; }`);
      run = false;
    }
  }
  return [...steps, "  return p;", "}"].join("\n");
}
