// Attach a second float target in the test only. For each visible pixel,
// store the source position at the actual first hit, before lighting/FXAA.
// This measures the drawn feature independently of the CPU pick and URL.
export function watchPrograms() {
  const proto = globalThis.WebGL2RenderingContext.prototype;
  globalThis.programs = { compiles: 0, links: 0 };
  const compile = proto.compileShader,
    link = proto.linkProgram,
    source = proto.shaderSource,
    draw = proto.drawArrays;
  proto.compileShader = function (shader) {
    globalThis.programs.compiles++;
    compile.call(this, shader);
  };
  proto.linkProgram = function (program) {
    globalThis.programs.links++;
    link.call(this, program);
  };
  proto.shaderSource = function (shader, code) {
    if (code.includes("vec2 hit = trace(cameraPosition,dir,samples);")) {
      code = code
        .replace(
          "out vec4 color;",
          "layout(location=0) out vec4 color; layout(location=1) out vec4 tracked;",
        )
        .replace("float t = hit.x;", "tracked=vec4(0.0); float t = hit.x;")
        .replace(
          "p += dir*hit.y;",
          "p += dir*hit.y; tracked=vec4(inverseWarp(p),1.0);",
        );
    }
    source.call(this, shader, code);
  };
  proto.drawArrays = function (...args) {
    if (!globalThis.track || !this.getParameter(this.FRAMEBUFFER_BINDING))
      return draw.apply(this, args);
    if (!this.getExtension("EXT_color_buffer_float"))
      throw new Error("Need float target to track a pull.");
    const w = this.drawingBufferWidth,
      h = this.drawingBufferHeight;
    const previous = this.getParameter(this.TEXTURE_BINDING_2D);
    const target = this.createTexture();
    this.bindTexture(this.TEXTURE_2D, target);
    this.texStorage2D(this.TEXTURE_2D, 1, this.RGBA32F, w, h);
    this.bindTexture(this.TEXTURE_2D, previous);
    this.framebufferTexture2D(
      this.FRAMEBUFFER,
      this.COLOR_ATTACHMENT1,
      this.TEXTURE_2D,
      target,
      0,
    );
    this.drawBuffers([this.COLOR_ATTACHMENT0, this.COLOR_ATTACHMENT1]);
    draw.apply(this, args);
    this.readBuffer(this.COLOR_ATTACHMENT1);
    const data = new Float32Array(w * h * 4);
    this.readPixels(0, 0, w, h, this.RGBA, this.FLOAT, data);
    globalThis.hits = { w, h, data };
    this.readBuffer(this.COLOR_ATTACHMENT0);
    this.drawBuffers([this.COLOR_ATTACHMENT0]);
    this.framebufferTexture2D(
      this.FRAMEBUFFER,
      this.COLOR_ATTACHMENT1,
      this.TEXTURE_2D,
      null,
      0,
    );
    this.deleteTexture(target);
  };
  globalThis.track = true;
}

export function closestHit([a, b, c]) {
  const { w, h, data } = globalThis.hits;
  let best = Infinity,
    x = 0,
    y = 0;
  for (let i = 0; i < w * h; i++) {
    const j = 4 * i;
    if (data[j + 3] === 0) continue;
    const d =
      (data[j] - a) ** 2 + (data[j + 1] - b) ** 2 + (data[j + 2] - c) ** 2;
    if (d < best) {
      best = d;
      x = (i % w) + 0.5;
      y = h - Math.floor(i / w) - 0.5;
    }
  }
  const rect = document.querySelector("canvas").getBoundingClientRect();
  return {
    x: rect.x + (x * rect.width) / w,
    y: rect.y + (y * rect.height) / h,
    cm: Math.sqrt(best),
  };
}
