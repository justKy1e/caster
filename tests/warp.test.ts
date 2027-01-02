import { expect, test, describe } from "vitest";
import { Matrix3 } from "three";
import { warp, type Point, type Warp } from "../src/state/scene";
import {
  forwardPoint,
  inverseMap,
  inverseStack,
  planWarps,
  type Bounds,
} from "../src/warp/maps";

const canonical: Bounds = [
  [-12, -18, -23],
  [12, 15, 6],
];
const types = ["twist", "ripple", "drag", "bend", "bulge", "slice"];
function* grid([lo, hi]: Bounds) {
  const values = lo.map((x, i) =>
    Array.from({ length: 11 }, (_, j) => x + ((hi[i] - x) * j) / 10),
  );
  for (const x of values[0])
    for (const y of values[1])
      for (const z of values[2]) yield [x, y, z] as Point;
}
function delta(a: Point, b: Point) {
  return a.map((x, i) => x - b[i]);
}
function shift(p: Point, i: number, h: number): Point {
  const q: Point = [...p];
  q[i] += h;
  return q;
}

describe.each(types)("%s", (type) => {
  test("strength zero is exactly the identity, including its ray box", () => {
    const w = warp({ type, strength: 0 });
    for (const p of grid(canonical)) expect(inverseMap(p, w)).toEqual(p);
    expect(planWarps(canonical, [w])).toMatchObject({
      bounds: canonical,
      stretch: 1,
    });
  });

  test("one-sided finite differences agree across the grid and the joins", () => {
    const h = 1e-5;
    const w = warp({ type, strength: 1 });
    // Both band edges, slab ramps, tangent tails, drag and radial cutoffs.
    const joins: Point[] = [
      -9,
      6,
      9,
      -5,
      -6,
      -2.5,
      0.5,
      4,
      -3,
      ...[-1, 1].map((sign) => -3 + sign * 15 * Math.sin((57 * Math.PI) / 180)),
    ].map((y) => [2, y, -1]);
    joins.push([1, 0.5, 2.5], [1, -8.5, 2.5], [8.5, 0, -2.5], [-2, 0, -2.5]);
    let worst = 0,
      maxMove = 0;
    for (const p of [...grid(canonical), ...joins]) {
      const q = inverseMap(p, w);
      maxMove = Math.max(maxMove, Math.hypot(...delta(p, q)));
      for (let i = 0; i < 3; i++) {
        const left = inverseMap(shift(p, i, -h), w);
        const right = inverseMap(shift(p, i, h), w);
        const jump = q.map((x, j) => (left[j] + right[j] - 2 * x) / h);
        worst = Math.max(worst, Math.hypot(...jump));
      }
    }
    expect(worst).toBeLessThan(0.0002);
    expect(maxMove).toBeGreaterThan(1);
  });
});

function derivative(p: Point, stack: Warp[]) {
  const h = 1e-5;
  const columns = [0, 1, 2].flatMap((i) => {
    const plus = inverseStack(shift(p, i, h), stack);
    const minus = inverseStack(shift(p, i, -h), stack);
    return delta(plus, minus).map((x) => x / (2 * h));
  });
  return new Matrix3().fromArray(columns);
}

// The norm bound must hold in every direction, not only along the axes.
// By Sylvester's criterion (L² I - JᵀJ) is positive definite iff its three
// leading principal minors are positive. Allow 1 ppm for finite differences.
function checkJacobian(stack: Warp[]) {
  const { bounds, stretch } = planWarps(canonical, stack);
  let minMinor = Infinity,
    minDet = Infinity;
  for (const p of [
    ...grid(bounds),
    [-2, 0, -2.5] as Point,
    [0, -4, 2.5] as Point,
  ]) {
    const j = derivative(p, stack);
    minDet = Math.min(minDet, j.determinant());
    const m = j
      .clone()
      .transpose()
      .multiply(j)
      .multiplyScalar(-1 / (stretch * 1.000001) ** 2);
    const a = m.elements;
    a[0]++;
    a[4]++;
    a[8]++;
    minMinor = Math.min(
      minMinor,
      a[0],
      a[0] * a[4] - a[1] * a[3],
      m.determinant(),
    );
  }
  expect(minMinor).toBeGreaterThan(0);
  expect(minDet).toBeGreaterThan(0);
}

const stacks = types.flatMap((type) =>
  [1, -1].map((strength) => [warp({ type, strength })]),
);
stacks.push(
  [
    warp({ type: "drag", direction: [3, -1, 1], strength: 1 }),
    warp({ type: "twist", axis: "z", strength: -1 }),
  ],
  [
    warp({ type: "bend", axis: "x" }),
    warp({ type: "slice", strength: -1 }),
    warp({ type: "twist", axis: "x" }),
  ],
  types.map((type) => warp({ type })),
);
for (const stack of stacks) {
  const label = stack.map((w) => w.type + " " + w.strength).join(", ");
  test("positive Jacobian and conservative stretch for " + label, () =>
    checkJacobian(stack),
  );
  test(
    "swept box encloses the forward image and sampling recovers the source for " +
      label,
    () => {
      const {
        bounds: [lo, hi],
      } = planWarps(canonical, stack);
      let error = 0,
        escape = 0;
      for (const p of grid(canonical)) {
        const q = forwardPoint(p, stack);
        error = Math.max(
          error,
          Math.hypot(...delta(inverseStack(q, stack), p)),
        );
        escape = Math.max(escape, ...delta(q, hi), ...delta(lo, q));
      }
      expect(error).toBeLessThan(1e-7);
      expect(escape).toBeLessThan(1e-10);
    },
  );
}

test("drag falloff is unchanged along its direction, including far beyond the source box", () => {
  const drag = warp({
    type: "drag",
    direction: [0, 3, 4],
    center: [0, 0, 0],
    strength: 1,
  });
  const p: Point = [2, 0, 0],
    q: Point = [2, 30, 40];
  const a = delta(inverseMap(p, drag), p);
  delta(inverseMap(q, drag), q).forEach((x, i) =>
    expect(x).toBeCloseTo(a[i], 10),
  );
});

test("reject an untraceable stack instead of rounding down its stretch", () => {
  expect(() =>
    planWarps(canonical, Array(6).fill(warp({ type: "slice", strength: 1 }))),
  ).toThrow("stretch");
});
