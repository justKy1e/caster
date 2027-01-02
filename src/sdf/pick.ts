import { DataUtils, type Data3DTexture, type Ray } from "three";
import { inverseStack, type WarpPlan } from "../warp/maps";
import type { Point } from "../state/scene";
import type { Level, Metadata } from "./volume";

// Mirror R16F LINEAR with CLAMP_TO_EDGE, sampling the same half floats
// already resident for upload. The centre of voxel zero is half a cell in.
export function sampler(texture: Data3DTexture, level: Level, meta: Metadata) {
  const data = texture.image.data as Uint16Array;
  const [width, height] = level.dimensions;
  const read = (index: number) => DataUtils.fromHalfFloat(data[index]);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return (q: Point) => {
    const outside = q.map((v, i) =>
      Math.max(0, meta.bounds[0][i] - v, v - meta.bounds[1][i]),
    );
    const wall = Math.hypot(...outside);
    if (wall >= meta.band) return meta.band;
    const cell = q.map((v, i) =>
      Math.max(
        0,
        Math.min(
          level.dimensions[i] - 1,
          (v - level.gridBounds[0][i]) / level.voxelSize - 0.5,
        ),
      ),
    );
    const [x, y, z] = cell.map(Math.floor);
    const [u, v, w] = cell.map((c) => c - Math.floor(c));
    const row = (j: number, k: number) => {
      const index = x + width * (j + height * k);
      return u ? mix(read(index), read(index + 1), u) : read(index);
    };
    const plane = (k: number) =>
      v ? mix(row(y, k), row(y + 1, k), v) : row(y, k);
    const d = w ? mix(plane(z), plane(z + 1), w) : plane(z);
    return wall > 0 ? Math.max(wall, d) : d;
  };
}

// Intersect the expanded world box, then advance by source-space chords
// just as in the fragment shader. Keep the hit in distorted coordinates.
export function pick(
  ray: Ray,
  plan: WarpPlan,
  sample: ReturnType<typeof sampler>,
  band: number,
) {
  const o = ray.origin.toArray(),
    dir = ray.direction.toArray();
  let t = 0,
    end = Infinity;
  for (let i = 0; i < 3; i++) {
    const a = (plan.bounds[0][i] - o[i]) / (dir[i] || 1e-12);
    const b = (plan.bounds[1][i] - o[i]) / (dir[i] || 1e-12);
    t = Math.max(t, Math.min(a, b));
    end = Math.min(end, Math.max(a, b));
  }
  const point = (depth: number) => o.map((v, i) => v + dir[i] * depth) as Point;
  const warp = (depth: number) => inverseStack(point(depth), plan.stack);
  let q = warp(t),
    rate = 1,
    previous = 0,
    step = 0;
  for (let i = 0; i < 2048 && t <= end; i++) {
    const d = Math.min(sample(q), band);
    if (d < 0.001) return point(d < 0 ? t + (step * d) / (previous - d) : t);
    previous = d;
    step = d / Math.max(1, rate);
    for (let retry = 0; retry <= 8; retry++) {
      if (retry === 8) step = (0.95 * d) / plan.stretch;
      const next = warp(t + step);
      const chord = Math.hypot(next[0] - q[0], next[1] - q[1], next[2] - q[2]);
      if (chord <= 0.95 * d || retry === 8) {
        rate = chord / step;
        q = next;
        t += step;
        break;
      }
      step *= (0.95 * 0.95 * d) / chord;
    }
  }
  return null;
}
