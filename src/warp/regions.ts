import type { EdgeNoise, Point, Region } from "../state/scene";

export function smooth(a: number, b: number, x: number) {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

export function unit(v: Point) {
  const length = Math.hypot(...v);
  return v.map((x) => x / length) as Point;
}

// Only the phase offsets depend on the seed. Pass the same phases as uniforms
// to avoid different CPU and GPU random sequences.
export function phases(seed: number): Point {
  const next = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed * ((2 * Math.PI) / 4294967296);
  };
  return [next(), next(), next()];
}

function displacement([x, y, z]: Point, n: EdgeNoise) {
  const [a, b, c] = phases(n.seed);
  const k = (2 * Math.PI) / (Math.sqrt(5) * n.wavelength);
  return (
    (n.amplitude *
      (Math.sin((x + 2 * z) * k + a) +
        Math.sin((y - 2 * x) * k + b) +
        Math.sin((z + 2 * y) * k + c))) /
    3
  );
}

// Positive on the selected side. The transition lies inside the region.
export function mask(p: Point, r: Region) {
  if (r.type === "whole") return 1;
  const noise = r.noise ? displacement(p, r.noise) : 0;
  const fade = (d: number) => smooth(0, r.softness, d);
  switch (r.type) {
    case "band": {
      const y = p[1] + noise;
      return fade(y - r.bottom) * fade(r.top - y);
    }
    case "sphere": {
      const d = Math.hypot(
        p[0] - r.center[0],
        p[1] - r.center[1],
        p[2] - r.center[2],
      );
      return fade(r.radius - d + noise);
    }
    case "half-space": {
      const normal = unit(r.normal);
      return fade(
        p.reduce((s, x, i) => s + x * normal[i], 0) - r.offset + noise,
      );
    }
  }
}

export function maskSlope(r: Region) {
  if (r.type === "whole") return 0;
  // Each wave has a unit direction. The two band ramps have opposing
  // derivatives, so their product also has slope at most 1.5 / softness.
  const edge = r.noise
    ? (2 * Math.PI * r.noise.amplitude) / r.noise.wavelength
    : 0;
  return (1.5 * (1 + edge)) / r.softness;
}
