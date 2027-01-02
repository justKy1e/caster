import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { ready } from "./render.mjs";

// Read the first pass before FXAA can hide even a one-pixel miss. Flood
// fill the background from the frame edge. Remaining clear pixels are holes.
export function inspectCoverage(countSteps) {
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
  // For the stack studies only, attach a second output to the same draw.
  // Store the primary sample count in two bytes, independent of FXAA.
  const source = gl.shaderSource;
  const call = "vec2 hit = trace(cameraPosition,dir,samples);";
  if (countSteps)
    gl.shaderSource = function (shader, code) {
      if (code.includes(call))
        code = code
          .replace(
            "out vec4 color;",
            "layout(location=0) out vec4 color; layout(location=1) out vec4 counts;",
          )
          .replace(
            call,
            call +
              " counts = vec4(float(samples%256),float(samples/256),0,255)/255.0;",
          );
      source.call(this, shader, code);
    };
  const draw = gl.drawArrays;
  gl.drawArrays = function (...args) {
    if (!this.getParameter(this.FRAMEBUFFER_BINDING))
      return draw.apply(this, args);
    const w = this.drawingBufferWidth,
      h = this.drawingBufferHeight;
    let counts;
    if (countSteps) {
      const prev = this.getParameter(this.TEXTURE_BINDING_2D);
      counts = this.createTexture();
      this.bindTexture(this.TEXTURE_2D, counts);
      this.texStorage2D(this.TEXTURE_2D, 1, this.RGBA8, w, h);
      this.bindTexture(this.TEXTURE_2D, prev);
      this.framebufferTexture2D(
        this.FRAMEBUFFER,
        this.COLOR_ATTACHMENT1,
        this.TEXTURE_2D,
        counts,
        0,
      );
      this.drawBuffers([this.COLOR_ATTACHMENT0, this.COLOR_ATTACHMENT1]);
    }
    draw.apply(this, args);
    const rgba = new Uint8Array(w * h * 4);
    this.readPixels(0, 0, w, h, this.RGBA, this.UNSIGNED_BYTE, rgba);
    const coverage = { hash: globalThis.location.hash, ...measure(rgba, w, h) };
    if (countSteps) {
      this.readBuffer(this.COLOR_ATTACHMENT1);
      this.readPixels(0, 0, w, h, this.RGBA, this.UNSIGNED_BYTE, rgba);
      this.readBuffer(this.COLOR_ATTACHMENT0);
      this.drawBuffers([this.COLOR_ATTACHMENT0]);
      this.framebufferTexture2D(
        this.FRAMEBUFFER,
        this.COLOR_ATTACHMENT1,
        this.TEXTURE_2D,
        null,
        0,
      );
      this.deleteTexture(counts);
      let rays = 0,
        total = 0,
        max = 0;
      for (let i = 0; i < rgba.length; i += 4) {
        const steps = rgba[i] + 256 * rgba[i + 1];
        if (!steps) continue;
        rays++;
        total += steps;
        max = Math.max(max, steps);
      }
      Object.assign(coverage, { rays, total, max });
    }
    globalThis.coverage = coverage;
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
