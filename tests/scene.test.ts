import { test, expect } from "vitest";
import { activeWarps, readScene, sceneHash, warp } from "../src/state/scene";

test("a short hand-edited hash and a complete shared scene both round trip", () => {
  const scene = readScene(
    '#{"warps":[{"type":"ripple","phase":45}]}',
    "womans-head",
  );
  expect(scene.head).toBe("womans-head");
  expect(scene.warps).toEqual([
    warp({ type: "ripple", strength: 0.5, phase: 45 }),
  ]);
  scene.camera = { target: [3, 1, -6], position: [2.33, -10, 101] };
  expect(readScene(sceneHash(scene), "napoleon")).toEqual(scene);
  expect(readScene("").camera).toBe(1);
  expect(activeWarps(readScene(""))).toEqual([]);
});

test("a scene applies only the selected head stack, then the shared stack", () => {
  const scene = readScene(
    JSON.stringify({
      headWarps: {
        napoleon: [{ type: "twist" }],
        "womans-head": [{ type: "slice" }],
      },
      warps: [
        { type: "drag", strength: 0 },
        { type: "bulge", strength: -1 },
      ],
      camera: "eyes",
    }),
  );
  expect(activeWarps(scene).map((w) => w.type)).toEqual(["twist", "bulge"]);
  scene.head = "womans-head";
  expect(activeWarps(scene).map((w) => w.type)).toEqual(["slice", "bulge"]);
  expect(readScene(sceneHash(scene))).toEqual(scene);
});

test("bad URL input is rejected before shader generation", () => {
  for (const hash of [
    "#%",
    "[]",
    '{"v":2}',
    '{"camera":8}',
    '{"head":"unknown"}',
    '{"warps":19}',
  ])
    expect(() => readScene(hash)).toThrow();
  for (const params of [
    { type: "unknown" },
    { type: "twist", top: 3, bottom: 3 },
    { type: "twist", axis: "q" },
    { type: "ripple", strength: 1.01 },
    { type: "ripple", wavelength: 0 },
    { type: "drag", direction: [0, 0, 0] },
    { type: "bulge", radius: -10 },
    { type: "bulge", amount: 1 },
    { type: "slice", softness: 0 },
    { type: "bend", angle: 90 },
    { type: "bend", pivot: [0, 0, NaN] },
  ])
    expect(() => warp(params)).toThrow();
});
