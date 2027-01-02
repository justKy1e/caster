import { existsSync } from "node:fs";
import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, test, expect } from "vitest";
import { warp, type Point } from "../src/state/scene";
import { inverseStack } from "../src/warp/maps";
import visibility from "../shaders/visibility.glsl?raw";
import { warpShader } from "../src/warp/shader";

// Runs inside Chromium. Each vertex supplies one world-space probe and
// lands exactly at the centre of a unique pixel in an RGBA32F attachment.
function renderProbes({
  points,
  shaders,
}: {
  points: Point[];
  shaders: string[];
}) {
  const gl = document.createElement("canvas").getContext("webgl2")!;
  if (!gl?.getExtension("EXT_color_buffer_float"))
    throw new Error("The GPU parity test needs a float WebGL2 target.");
  const n = points.length;
  gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, n, 1);
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_2D,
    gl.getParameter(gl.TEXTURE_BINDING_2D),
    0,
  );
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
    throw new Error("Incomplete float framebuffer.");
  gl.viewport(0, 0, n, 1);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array(points.flat()),
    gl.STATIC_DRAW,
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

  function compile(kind: number, source: string) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(
      shader,
      "#version 300 es\nprecision highp float;\n" + source,
    );
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(shader)!);
    return shader;
  }
  const vertex = compile(
    gl.VERTEX_SHADER,
    `
    layout(location=0) in vec3 probe;
    out vec3 p;
    void main() {
      p=probe;
      gl_Position=vec4(2.0*(float(gl_VertexID)+0.5)/${n}.0-1.0,0,0,1);
      gl_PointSize=1.0;
    }`,
  );
  return shaders.map((source) => {
    const program = gl.createProgram()!;
    gl.attachShader(program, vertex);
    gl.attachShader(
      program,
      compile(
        gl.FRAGMENT_SHADER,
        source +
          `
      in vec3 p;
      out vec4 value;
      void main(){ value=vec4(inverseWarp(p),1.0); }`,
      ),
    );
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(program)!);
    gl.useProgram(program);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, n);
    const data = new Float32Array(n * 4);
    gl.readPixels(0, 0, n, 1, gl.RGBA, gl.FLOAT, data);
    if (gl.getError() !== gl.NO_ERROR)
      throw new Error("WebGL probe read failed.");
    return Array.from(data);
  });
}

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
  const page = await browser.newPage();
  const results = await page.evaluate(renderProbes, {
    points,
    shaders: stacks.map(warpShader),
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

// A 15 cm light ray through a saturated field needs 40 advances at L=4.
// The second ray encounters an actual blocker after the empty stretch.
test("clamped distances advance shadows by band / stretch and never darken the surface", async () => {
  const shader = `
    #define DISTORTED
    const float voxel=0.125, band=1.5, stretch=4.0;
    float probes=0.0;
    vec2 intersectBox(vec3 p,vec3 light){ return vec2(0.0,15.0); }
    float distanceAt(vec3 p) {
      probes+=1.0;
      return p.x>0.5 && p.y>9.0 ? -0.1 : band;
    }
    ${visibility}
    vec3 inverseWarp(vec3 p) {
      vec3 up=vec3(0,1,0);
      float visible=shadow(p,up,0.32,1.0);
      float steps=probes;
      return vec3(visible,steps,occlusion(p,up,4.0));
    }`;
  const page = await browser.newPage();
  const [pixels] = await page.evaluate(renderProbes, {
    points: [
      [0, 0, 0],
      [1, 0, 0],
    ] satisfies Point[],
    shaders: [shader],
  });
  expect(pixels.slice(0, 4)).toEqual([1, 40, 1, 1]);
  expect(pixels.slice(4)).toEqual([0, 25, 1, 1]);
}, 60000);
