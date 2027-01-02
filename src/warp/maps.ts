import type { Axis, Point, Warp } from "../state/scene";

export type Bounds = [Point, Point];
export const radians = (degrees: number) => (degrees * Math.PI) / 180;
export const axes = { x: 0, y: 1, z: 2 } as const;
export const unit = (v: Point) => v.map((x) => x / Math.hypot(...v)) as Point;

// First coordinate moves, second runs along the spine of the bend.
export function bendPlane(axis: Axis) {
  return axis === "x" ? [2, 1] : axis === "y" ? [0, 2] : [0, 1];
}

function smooth(a: number, b: number, x: number) {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

// Sagitta of a circular arc, continued by its tangent beyond the end angle.
// The rationalised form avoids subtracting almost equal radii at the origin.
function arc(t: number, radius: number, angle: number) {
  const s = Math.abs(t),
    edge = Math.min(s, radius * Math.sin(angle));
  return (
    (edge * edge) / (radius + Math.sqrt(radius * radius - edge * edge)) +
    (s - edge) * Math.tan(angle)
  );
}

export function inverseMap(p: Point, w: Warp): Point {
  const s = w.strength;
  if (s === 0) return p;
  const q: Point = [...p];
  switch (w.type) {
    case "twist": {
      const axis = axes[w.axis],
        i = (axis + 1) % 3,
        j = (axis + 2) % 3;
      const a =
        -s * radians(w.angle) * (2 * smooth(w.bottom, w.top, p[axis]) - 1);
      const u = p[i] - w.pivot[i],
        v = p[j] - w.pivot[j];
      q[i] = w.pivot[i] + Math.cos(a) * u - Math.sin(a) * v;
      q[j] = w.pivot[j] + Math.sin(a) * u + Math.cos(a) * v;
      break;
    }
    case "ripple": {
      const phase = (2 * Math.PI * p[1]) / w.wavelength + radians(w.phase);
      q[0] -= s * w.amplitude * smooth(w.bottom, w.top, p[1]) * Math.sin(phase);
      break;
    }
    case "drag": {
      const n = unit(w.direction);
      const delta = p.map((x, i) => x - w.center[i]);
      const along = delta.reduce((t, x, i) => t + x * n[i], 0);
      // Project out the translation axis, so the weight is invariant along the drag.
      const r2 = delta.reduce((t, x, i) => t + (x - along * n[i]) ** 2, 0);
      const weight = Math.max(0, 1 - r2 / w.radius ** 2) ** 2;
      return p.map((x, i) => x - n[i] * s * w.distance * weight) as Point;
    }
    case "bend": {
      const [i, j] = bendPlane(w.axis);
      q[i] -= s * arc(p[j] - w.pivot[j], w.radius, radians(w.angle));
      break;
    }
    case "bulge": {
      const r2 = p.reduce((t, x, i) => t + (x - w.center[i]) ** 2, 0);
      const weight = Math.max(0, 1 - r2 / w.radius ** 2) ** 2;
      return p.map(
        (x, i) => x - (x - w.center[i]) * s * w.amount * weight,
      ) as Point;
    }
    case "slice": {
      const edge = Math.abs(p[1] - w.height) - w.thickness / 2;
      q[0] -= s * w.offset * (1 - smooth(0, w.softness, edge));
      break;
    }
  }
  return q;
}

export function inverseStack(p: Point, stack: Warp[]) {
  return stack.reduceRight(inverseMap, p);
}

function extent([lo, hi]: Bounds, axis: number, pivot: Point) {
  return Math.max(
    Math.abs(lo[axis] - pivot[axis]),
    Math.abs(hi[axis] - pivot[axis]),
  );
}
function twistRadius(box: Bounds, w: Extract<Warp, { type: "twist" }>) {
  const a = axes[w.axis];
  return Math.hypot(
    extent(box, (a + 1) % 3, w.pivot),
    extent(box, (a + 2) % 3, w.pivot),
  );
}

// Largest singular value of a unit shear with slope m. Rotations leave it unchanged.
function shear(m: number) {
  return (Math.hypot(2, m) + m) / 2;
}

export function maxStretch(w: Warp, box: Bounds): number {
  const s = Math.abs(w.strength);
  // max |smoothstep'| = 3/2. For the compact quartic falloff the maximum
  // occurs at r/R = 1/sqrt(3), with slope 8/(3 sqrt(3) R).
  switch (w.type) {
    case "twist":
      return shear(
        (3 * s * radians(w.angle) * twistRadius(box, w)) /
          Math.abs(w.top - w.bottom),
      );
    case "ripple":
      return shear(
        s *
          w.amplitude *
          ((2 * Math.PI) / w.wavelength + 1.5 / Math.abs(w.top - w.bottom)),
      );
    case "drag":
      return shear((s * w.distance * 8) / (3 * Math.sqrt(3) * w.radius));
    case "bend":
      return shear(s * Math.tan(radians(w.angle)));
    case "bulge": {
      // Tangential eigenvalue 1-a(1-u)^2, radial 1-a(1-u)(1-5u), u=r²/R².
      // On [0,1], (1-u)(1-5u) ranges from -0.8 to 1. Both stay positive.
      const a = w.strength * w.amount;
      return 1 + Math.max(-a, 0.8 * a);
    }
    case "slice":
      return shear((1.5 * s * w.offset) / w.softness);
  }
}

export function sweptBox(box: Bounds, w: Warp, inverse = false): Bounds {
  if (w.strength === 0) return box;
  const result: Bounds = [[...box[0]], [...box[1]]];
  const s = (inverse ? -1 : 1) * w.strength;
  function expand(i: number, shift: number) {
    result[shift < 0 ? 0 : 1][i] += shift;
  }
  function either(i: number, d: number) {
    expand(i, d);
    expand(i, -d);
  }
  switch (w.type) {
    case "twist": {
      // Intersect the swept cylinder with the maximum chord displacement.
      const r = twistRadius(box, w);
      const chord = 2 * r * Math.sin((Math.abs(s) * radians(w.angle)) / 2);
      for (let i = 0; i < 3; i++)
        if (i !== axes[w.axis]) {
          result[0][i] = Math.max(box[0][i] - chord, w.pivot[i] - r);
          result[1][i] = Math.min(box[1][i] + chord, w.pivot[i] + r);
        }
      break;
    }
    case "ripple":
      either(0, s * w.amplitude);
      break;
    case "drag":
      unit(w.direction).forEach((n, i) => expand(i, n * s * w.distance));
      break;
    case "bend": {
      const [i, j] = bendPlane(w.axis);
      expand(i, s * arc(extent(box, j, w.pivot), w.radius, radians(w.angle)));
      break;
    }
    case "bulge": {
      // max r(1-r²/R²)² is 16R/(25 sqrt(5)). Same displacement in either direction.
      // The support sphere maps to itself, so a wall outside it stays fixed.
      const shift =
        (Math.abs(s) * w.amount * w.radius * 16) / (25 * Math.sqrt(5));
      for (let i = 0; i < 3; i++) {
        const lo = Math.min(box[0][i], w.center[i] - w.radius);
        const hi = Math.max(box[1][i], w.center[i] + w.radius);
        result[0][i] = Math.max(lo, box[0][i] - shift);
        result[1][i] = Math.min(hi, box[1][i] + shift);
      }
      break;
    }
    case "slice":
      expand(0, s * w.offset);
      break;
  }
  return result;
}

export function planWarps(canonical: Bounds, stack: Warp[]) {
  const bounds = stack.reduce((box, w) => sweptBox(box, w), canonical);
  // Account for the input domain of each inverse, including points in
  // empty corners which a primary or shadow ray can visit.
  let domain = bounds,
    stretch = 1;
  for (const w of [...stack].reverse()) {
    stretch *= maxStretch(w, domain);
    domain = sweptBox(domain, w, true);
  }
  // At a typical 100 cm camera distance, 256x already takes the float32
  // progress threshold to 0.005 cm (5% of a fine voxel). Reject a scene
  // we can't trace reliably instead of silently limiting its step divisor.
  if (stretch > 256)
    throw new Error(
      "Combined stretch exceeds 256×. Reduce strengths or widen the transitions.",
    );
  return { bounds, stretch, stack };
}
export type WarpPlan = ReturnType<typeof planWarps>;

// Follow a landmark forward for the Eyes and Lips camera presets. The four
// shears and the twist preserve their driving coordinates. The radial map
// has strictly increasing radius, so a bounded bisection gives its inverse.
export function forwardPoint(point: Point, stack: Warp[]) {
  return stack.reduce((p, w) => {
    if (w.type !== "bulge")
      return inverseMap(p, { ...w, strength: -w.strength });
    const delta = p.map((x, i) => x - w.center[i]);
    const r = Math.hypot(...delta);
    if (!w.strength || r === 0 || r >= w.radius) return p;
    let lo = 0,
      hi = w.radius;
    for (let i = 0; i < 36; i++) {
      const mid = (lo + hi) / 2;
      const source =
        mid * (1 - w.strength * w.amount * (1 - (mid / w.radius) ** 2) ** 2);
      if (source < r) lo = mid;
      else hi = mid;
    }
    return delta.map(
      (x, i) => w.center[i] + (x * (lo + hi)) / (2 * r),
    ) as Point;
  }, point);
}
