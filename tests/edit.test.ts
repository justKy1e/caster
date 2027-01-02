import { expect, test } from "vitest";
import { Ray, Vector3 } from "three";
import { readFile } from "node:fs/promises";
import { presetName } from "../src/ui/stacks";
import { createEditor } from "../src/state/editor";
import {
  activeWarps,
  alignPull,
  makePull,
  orderedWarps,
  readScene,
  sceneHash,
  warp,
  type Warp,
} from "../src/state/scene";
import { warpData, warpShader } from "../src/warp/shader";
import { inverseStack, planWarps } from "../src/warp/maps";
import { pick, sampler } from "../src/sdf/pick";
import { unpack, type Metadata } from "../src/sdf/volume";

test("24 entries per head and 24 global, with disabled slots preserved on the GPU", () => {
  const list = Array.from({ length: 24 }, (_, i) => ({
    type: "ripple",
    disabled: i % 2 === 0,
  }));
  const scene = readScene(
    JSON.stringify({ headWarps: { napoleon: list }, warps: list }),
  );
  expect(orderedWarps(scene)).toHaveLength(48);
  expect(activeWarps(scene)).toHaveLength(24);
  expect(readScene(sceneHash(scene))).toEqual(scene);
  expect(() =>
    readScene(JSON.stringify({ warps: [...list, list[0]] })),
  ).toThrow(/24/);
});

test("changes in live values, zeros, noise and appended strokes only update uniforms", () => {
  const pull = makePull([0, -3.7, 2.8], [3.3, 2, 0], 4);
  for (const type of ["twist", "drag", "bend", "slice", "ripple", "bulge"]) {
    for (const shape of ["whole", "sphere", "half-space", "band"]) {
      const first = warp({ type, region: { type: shape } });
      const second = warp({
        type,
        strength: 0,
        region: { type: shape, softness: 5, noise: { seed: 55 } },
      });
      const list = [pull, first, pull, pull, second];
      const updated = [pull, second, pull, pull, first];
      expect(warpShader(list)).toEqual(warpShader(updated));
      expect(warpData(list)).not.toEqual(warpData(updated));
      expect(warpShader([...list, pull, pull])).toEqual(warpShader(list));
    }
  }
  expect(warpShader([])).toEqual(warpShader(Array(24).fill(pull)));
  expect(warpShader([warp({ type: "twist" })])).not.toEqual(
    warpShader([warp({ type: "twist", axis: "z" })]),
  );
});

test("history coalesces a gesture and cancels an abandoned stroke", () => {
  const scene = readScene("");
  const editor = createEditor(scene, () => {});
  for (let i = 0; i < 50; i++) {
    editor.begin();
    scene.warps[0] = warp({ type: "twist", angle: i });
  }
  editor.commit();
  const final = sceneHash(scene);
  editor.undo();
  expect(editor.canUndo).toBe(false);
  expect(scene.warps).toHaveLength(0);
  editor.redo();
  expect(sceneHash(scene)).toBe(final);
  editor.begin();
  scene.warps.length = 0;
  editor.cancel();
  expect(sceneHash(scene)).toBe(final);
  editor.undo();
  editor.change(() => (scene.camera = 2));
  expect(editor.canRedo).toBe(false);
});

test("the inverse of the linked destination stays at the grab through size, depth and strength edits", () => {
  const pull = makePull([-0.1, -3.7, 2.8], [11, 3, -4], 2);
  for (const strength of [1, 0.5, -1, 0]) {
    pull.strength = strength;
    pull.pullDepth = 3.5;
    alignPull(pull);
    if (pull.region.type !== "sphere") throw new Error("Missing sphere");
    expect(pull.region.radius).toBeGreaterThanOrEqual(
      1.75 * Math.abs(strength * pull.distance),
    );
    expect(pull.region.softness).toBe(pull.region.radius);
    inverseStack(pull.region.center, [pull]).forEach((v, i) =>
      expect(v).toBeCloseTo(pull.center[i], 9),
    );
    expect(warp(JSON.parse(JSON.stringify(pull)))).toEqual(pull);
  }
});

test.each(["napoleon", "womans-head"])(
  "pick the visible %s surface, then pick it again after two mixed warps",
  async (head) => {
    const dir = "public/heads/" + head + "/";
    const meta: Metadata = JSON.parse(
      await readFile(dir + "meta.json", "utf8"),
    );
    const level = meta.levels.find((l) => l.resolution === 128)!;
    const bytes = await readFile(dir + level.file);
    const texture = await unpack(new Response(bytes).body!, level, () => {});
    const sample = sampler(texture, level, meta);
    const stack: Warp[] = [];
    function at(x: number, y: number) {
      return pick(
        new Ray(new Vector3(x, y, 100), new Vector3(0, 0, -1)),
        planWarps(meta.bounds, stack),
        sample,
        meta.band,
      );
    }
    expect(at(12, 12)).toBeNull();
    stack.push(warp({ type: "twist", strength: 0.18 }));
    const first = at(0, -3.8)!;
    expect(Math.abs(sample(inverseStack(first, stack)))).toBeLessThan(0.002);
    stack.push(makePull(first, [2, 0, 0], 4.5));
    const second = at(2, -3.8)!;
    expect(second[2]).toBeCloseTo(first[2], 2);
    expect(Math.abs(sample(inverseStack(second, stack)))).toBeLessThan(0.002);
    texture.dispose();
  },
);

test("a shared nose pull is still a preset after reloading the link", () => {
  const scene = readScene("");
  scene.headWarps.napoleon = [makePull([0, -3.8, 2.5], [3.8, 0.6, 0], 3.8)];
  expect(presetName(readScene(sceneHash(scene)))).toBe("nose-pull");
});

test("a long freehand pull can become an independent spherical drag", () => {
  const stroke = makePull([0, -3, 2], [30, -6, 0], 8);
  delete stroke.pullDepth;
  expect(warp(stroke)).toEqual(stroke);
});
