import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { ready } from "./render.mjs";

// Read the first pass before FXAA can hide even a one-pixel miss. Flood
// fill the background from the frame edge. Remaining clear pixels are holes.
function inspectCoverage() {
  function measure(rgba, width, height) {
    const n = width * height;
    const visited = new Uint8Array(n);
    const queue = new Uint32Array(n);
    let end = 0,
      hits = 0,
      clipped = 0,
      exhausted = 0;
    function visit(i) {
      if (!visited[i] && rgba[4 * i + 3] === 0) {
        visited[i] = 1;
        queue[end++] = i;
      }
    }
    for (let i = 0; i < n; i++) {
      const a = rgba[4 * i + 3];
      if (a === 255) hits++;
      else if (a !== 0) exhausted++;
      if (
        i < width ||
        i >= n - width ||
        i % width === 0 ||
        i % width === width - 1
      ) {
        if (a) clipped++;
        visit(i);
      }
    }
    for (let k = 0; k < end; k++) {
      const i = queue[k];
      if (i % width > 0) visit(i - 1);
      if (i % width < width - 1) visit(i + 1);
      if (i >= width) visit(i - width);
      if (i < n - width) visit(i + width);
    }
    return { holes: n - end - hits - exhausted, clipped, exhausted, hits };
  }

  const gl = globalThis.WebGL2RenderingContext.prototype;
  const draw = gl.drawArrays;
  gl.drawArrays = function (...args) {
    draw.apply(this, args);
    if (!this.getParameter(this.FRAMEBUFFER_BINDING)) return;
    const w = this.drawingBufferWidth,
      h = this.drawingBufferHeight;
    const rgba = new Uint8Array(w * h * 4);
    this.readPixels(0, 0, w, h, this.RGBA, this.UNSIGNED_BYTE, rgba);
    globalThis.coverage = {
      hash: globalThis.location.hash,
      ...measure(rgba, w, h),
    };
  };
}

const operators = [
  "twist",
  "ripple",
  "drag",
  "bend",
  "bulge",
  "pinch",
  "slice",
];

async function capture(page, url, warps, path) {
  url.hash = encodeURIComponent(JSON.stringify({ warps }));
  await page.goto(url.href);
  await ready(page, 256);
  await page.waitForFunction(
    (hash) => globalThis.coverage?.hash === hash,
    url.hash,
  );
  const { holes, clipped, exhausted, hits } = await page.evaluate(
    () => globalThis.coverage,
  );
  assert.ok(hits > 40000, "Empty canvas");
  const png = await page.locator("canvas").screenshot({ path });
  assert.deepEqual(
    { holes, clipped, exhausted },
    { holes: 0, clipped: 0, exhausted: 0 },
    path,
  );
  return png;
}

export async function captureDistortions(browser, base) {
  const page = await browser.newPage({
    viewport: { width: 1184, height: 736 },
  });
  page.setDefaultTimeout(120000);
  await page.addInitScript(inspectCoverage);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  try {
    const url = new URL(base);
    for (const head of ["napoleon", "womans-head"]) {
      url.searchParams.set("head", head);
      const folder = "shots/warp/" + head;
      await mkdir(folder, { recursive: true });
      const plain = await capture(page, url, []);
      const zeros = operators
        .filter((t) => t !== "pinch")
        .map((type) => ({ type, strength: 0 }));
      const zero = await capture(page, url, zeros);
      assert.ok(plain.equals(zero), "Zero strength changed " + head);
      for (const name of operators) {
        const type = name === "pinch" ? "bulge" : name;
        for (const [suffix, level] of [
          ["medium", 0.5],
          ["maximum", 1],
        ]) {
          const strength = name === "pinch" ? -level : level;
          const path = folder + "/" + name + "-" + suffix + ".png";
          const png = await capture(page, url, [{ type, strength }], path);
          assert.ok(!plain.equals(png), path);
          assert.deepEqual(errors, []);
        }
        console.log("Checked coverage at both strengths", head, name);
      }
    }
  } finally {
    await page.close();
  }
}
