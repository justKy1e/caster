import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { inspectCoverage } from "./distortion.mjs";
import { ready } from "./render.mjs";

const studies = [
  ["napoleon", "ripple"],
  ["napoleon", "nose-drag"],
  ["napoleon", "twist-ripple-drag"],
  ["womans-head", "half-slice"],
  ["womans-head", "bend-pinch-slice"],
  ["womans-head", "band-twist"],
];

async function waitForScene(page) {
  await ready(page, 256);
  await page.waitForFunction(
    () => globalThis.coverage?.hash === globalThis.location.hash,
  );
}

async function checkReorder(page, key) {
  const local = key === "twist-ripple-drag";
  const id = local ? "napoleon" : "global";
  const list = page.locator("#stack-" + id);
  const before = await page.locator("canvas").screenshot();
  const down = list.getByRole("button", { name: /down/ }).first();
  await down.click();
  await waitForScene(page);
  const scene = JSON.parse(
    decodeURIComponent(new URL(page.url()).hash.slice(1)),
  );
  assert.equal(scene.camera, 2);
  assert.deepEqual(
    scene.headWarps.napoleon.map((w) => w.type),
    local ? ["ripple", "twist"] : ["bend"],
  );
  assert.deepEqual(
    scene.warps.map((w) => w.type),
    local ? ["drag"] : ["slice", "bulge"],
  );
  const after = await page.locator("canvas").screenshot();
  assert.ok(!before.equals(after), "Stack order must affect the render");
  // The inactive head retains its own order when switching scans.
  if (local) {
    await page.locator("#head").selectOption("womans-head");
    await page.locator("#stack-womans-head").waitFor();
    await waitForScene(page);
    const state = JSON.parse(
      decodeURIComponent(new URL(page.url()).hash.slice(1)),
    );
    assert.deepEqual(state.headWarps, scene.headWarps);
    assert.deepEqual(state.warps, scene.warps);
    assert.equal(state.head, "womans-head");
  }
}

export async function captureStacks(browser, base) {
  const page = await browser.newPage({
    viewport: { width: 1184, height: 736 },
  });
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.addInitScript(inspectCoverage, true);
  await mkdir("shots/stacks", { recursive: true });
  const stats = [];
  try {
    for (const [head, key] of studies) {
      const url = new URL("?head=" + head + "#" + key, base);
      await page.goto(url.href);
      for (const view of ["front", "three-quarter"]) {
        if (view === "three-quarter") await page.keyboard.press("2");
        await waitForScene(page);
        if (view === "front" && key === "twist-ripple-drag")
          await page.screenshot({ path: "shots/stacks/order.png" });
        const { hits, holes, clipped, exhausted, rays, total, max } =
          await page.evaluate(() => globalThis.coverage);
        const file = key + "-" + view;
        await page
          .locator("canvas")
          .screenshot({ path: "shots/stacks/" + file + ".png" });
        const mean = Number((total / rays).toFixed(2));
        console.log(file, { hits, holes, clipped, exhausted, rays, mean, max });
        assert.deepEqual(errors, []);
        assert.ok(
          hits > 20000 && mean > 0 && max >= mean,
          "Missing render or counters",
        );
        assert.deepEqual(
          { holes, clipped, exhausted },
          { holes: 0, clipped: 0, exhausted: 0 },
          file,
        );
        stats.push({ head, key, view, rays, total, mean, max });
      }
      if (key === "twist-ripple-drag" || key === "bend-pinch-slice")
        await checkReorder(page, key);
      assert.deepEqual(errors, []);
    }
    await writeFile(
      "shots/stacks/steps.json",
      JSON.stringify(stats, null, 2) + "\n",
    );
  } finally {
    await page.close();
  }
}
