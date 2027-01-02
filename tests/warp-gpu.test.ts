import { existsSync } from "node:fs";
import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, test, expect } from "vitest";
import {
  makePull,
  activeWarps,
  readScene,
  warp,
  type Point,
} from "../src/state/scene";
import { inverseStack } from "../src/warp/maps";
import visibility from "../shaders/visibility.glsl?raw";
import { warpShader, warpData } from "../src/warp/shader";

import { renderProbes } from "./probes";
import chord from "../shaders/chord.glsl?raw";
import { compareMarchers } from "./march";

let browser: Browser;
beforeAll(async () => {
  const executablePath =
    process.env.CHROMIUM_PATH ??
    [
      chromium.executablePath(),
      "/usr/bin/google-chrome",
      "/usr/bin/chromium",
    ].find((p) => existsSync(p));
  browser = await chromium.launch({
    executablePath,
    args: ["--enable-unsafe-swiftshader"],
  });
}, 60000);
afterAll(() => browser?.close());

test("production GLSL inverse maps agree with TypeScript on an RGBA32F target", async () => {
  const points: Point[] = [];
  for (const x of [-12, -3.25, -2, 0, 5, 15])
    for (const y of [-18, -9, -6, -5, -4, -2.5, -1, 0, 0.5, 4, 6, 9, 15])
      for (const z of [-23, -8.5, -2.5, 0, 2.5, 6]) points.push([x, y, z]);
  const types = ["twist", "ripple", "drag", "bend", "bulge", "slice"];
  const stacks = [0, 0.5, 1, -1].flatMap((strength) =>
    types.map((type) => [warp({ type, strength })]),
  );
  stacks.push(
    [
      warp({ type: "drag", direction: [-3, 4, 1] }),
      warp({ type: "twist", axis: "x" }),
      warp({ type: "slice" }),
    ],
    [
      warp({ type: "bend", axis: "y", radius: 8 }),
      warp({ type: "twist", axis: "z", angle: 110 }),
    ],
    types.map((type) => warp({ type, strength: 0.3 })),
  );
  // Probe every operator across flat, round and noisy inclined edges.
  for (const type of types)
    for (const region of [
      { type: "band", bottom: -7, top: 4, softness: 4 },
      { type: "sphere", center: [-2, -3, 1], radius: 9, softness: 5 },
      {
        type: "half-space",
        normal: [1, 2, -3],
        offset: -3,
        noise: { seed: 674 },
      },
    ])
      stacks.push([warp({ type, strength: 1, region })]);
  stacks.push(activeWarps(readScene("#band-twist", "womans-head")));
  const strokes = Array.from({ length: 48 }, (_, i) =>
    makePull(
      [(i % 4) - 2, (i % 8) - 4, 2],
      [0.06, ((i % 3) - 1) * 0.08, 0.01],
      4,
    ),
  );
  stacks.push(strokes, [
    ...strokes.slice(0, 3),
    warp({ type: "twist" }),
    ...strokes.slice(4, 7),
    warp({ type: "bend" }),
    ...strokes.slice(8, 10),
  ]);
  const page = await browser.newPage();
  const results = await page.evaluate(renderProbes, {
    points,
    blocks: stacks.map((s) => Array.from(warpData(s))),
    shaders: stacks.map(
      (stack) =>
        warpShader(stack) +
        "\nvec4 probeValue(vec3 p){return vec4(inverseWarp(p),1.0);}\n",
    ),
  });
  let error = 0;
  results.forEach((pixels, i) => {
    points.forEach((p, j) => {
      const expected = inverseStack(p, stacks[i]);
      if (pixels[4 * j + 3] !== 1) throw new Error("Missing GPU probe");
      expected.forEach((q, k) => {
        error = Math.max(error, Math.abs(q - pixels[4 * j + k]));
      });
    });
  });

  console.log(
    points.length * stacks.length,
    "GPU probes, maximum coordinate error",
    error,
    "cm",
  );
  expect(error).toBeLessThan(0.0001);
}, 60000);

test("chord steps match first-hit depths from the conservative marcher", async () => {
  await compareMarchers(browser);
}, 120000);

// A saturated 15 cm ray needs at most 12 samples even with a huge global
// bound. The second ray meets a real blocker, the third stretches 4x.
test("saturated shadows advance locally without darkening", async () => {
  const shader = `
    const bool warped = true;
    const float voxel=0.125, band=1.5, stretch=512.0;
    float probes=0.0;
    vec2 intersectBox(vec3 p,vec3 light){ return vec2(0.0,15.0); }
    vec3 inverseWarp(vec3 p) {return vec3(p.x,p.y*(p.x>1.5?4.0:1.0),p.z);}
    float sourceDistance(vec3 q) {
      probes+=1.0;
      return q.x==1.0 && q.y>9.0 ? -0.1 : band;
    }
    float distanceAt(vec3 p){return sourceDistance(inverseWarp(p));}
    ${chord}
    ${visibility}
    vec4 probeValue(vec3 p) {
      vec3 up=vec3(0,1,0);
      float visible=shadow(p,up,0.32,1.0);
      float steps=probes;
      return vec4(visible,steps,occlusion(p,up,4.0),1.0);
    }`;
  const page = await browser.newPage();
  const [pixels] = await page.evaluate(renderProbes, {
    points: [
      [0, 0, 0],
      [1, 0, 0],
      [2, 0, 0],
    ] satisfies Point[],
    shaders: [shader],
  });
  expect(pixels[0]).toBe(1);
  expect(pixels[1]).toBeLessThanOrEqual(12);
  expect(pixels[2]).toBe(1);
  expect(pixels[4]).toBe(0);
  expect(pixels[8]).toBe(1);
  expect(pixels[9]).toBeGreaterThan(40);
  expect(pixels[9]).toBeLessThan(50);
}, 60000);
