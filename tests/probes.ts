import type { Point } from "../src/state/scene";
// Runs inside Chromium. Each vertex supplies one world-space probe and
// lands exactly at the centre of a unique pixel in an RGBA32F attachment.
export async function renderProbes({
  volume,
  points,
  shaders,
  blocks,
}: {
  volume?: { data: string; dimensions: Point };
  points: Point[];
  shaders: string[];
  blocks?: number[][];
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
  if (volume) {
    const bytes = Uint8Array.from(atob(volume.data), (c) => c.charCodeAt(0));
    const stream = new Response(bytes).body!.pipeThrough(
      new DecompressionStream("gzip"),
    );
    const raw = await new Response(stream).arrayBuffer();
    gl.bindTexture(gl.TEXTURE_3D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage3D(
      gl.TEXTURE_3D,
      0,
      gl.R16F,
      ...volume.dimensions,
      0,
      gl.RED,
      gl.HALF_FLOAT,
      new Uint16Array(raw),
    );
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    for (const axis of [
      gl.TEXTURE_WRAP_S,
      gl.TEXTURE_WRAP_T,
      gl.TEXTURE_WRAP_R,
    ])
      gl.texParameteri(gl.TEXTURE_3D, axis, gl.CLAMP_TO_EDGE);
  }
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
  return shaders.map((source, index) => {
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
      void main(){ value=probeValue(p); }`,
      ),
    );
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(program)!);
    gl.useProgram(program);
    if (blocks) {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.UNIFORM_BUFFER, buffer);
      gl.bufferData(
        gl.UNIFORM_BUFFER,
        new Float32Array(blocks[index]),
        gl.STATIC_DRAW,
      );
      gl.uniformBlockBinding(
        program,
        gl.getUniformBlockIndex(program, "Distortions"),
        0,
      );
      gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, buffer);
    }
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, n);
    const data = new Float32Array(n * 4);
    gl.readPixels(0, 0, n, 1, gl.RGBA, gl.FLOAT, data);
    if (gl.getError() !== gl.NO_ERROR)
      throw new Error("WebGL probe read failed.");
    return Array.from(data);
  });
}
