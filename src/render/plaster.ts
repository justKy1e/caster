import {
  BufferGeometry,
  Data3DTexture,
  Float32BufferAttribute,
  GLSL3,
  Mesh,
  RawShaderMaterial,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  Uniform,
  UniformsGroup,
  DynamicDrawUsage,
  WebGLRenderer,
  WebGLRenderTarget,
  type PerspectiveCamera,
} from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { FXAAShader } from "three/addons/shaders/FXAAShader.js";
import type { WarpPlan } from "../warp/maps";
import { warpData, warpShader } from "../warp/shader";
import vertexShader from "../../shaders/fullscreen.vert.glsl?raw";
import plaster from "../../shaders/plaster.frag.glsl?raw";
import chord from "../../shaders/chord.glsl?raw";
import trace from "../../shaders/trace.glsl?raw";
import visibility from "../../shaders/visibility.glsl?raw";
import type { Level, Metadata } from "../sdf/volume";

const fragmentShader = plaster
  .replace("// CHORD", chord)
  .replace("// TRACE", trace)
  .replace("// VISIBILITY", visibility);

export function createPlaster(
  canvas: HTMLCanvasElement,
  context: WebGL2RenderingContext,
  meta: Metadata,
  camera: PerspectiveCamera,
) {
  const renderer = new WebGLRenderer({ canvas, context });
  const uniforms = {
    volume: { value: null as Data3DTexture | null },
    boxMin: { value: new Vector3(...meta.bounds[0]) },
    boxMax: { value: new Vector3(...meta.bounds[1]) },
    gridMin: { value: new Vector3() },
    inverseExtent: { value: new Vector3() },
    voxel: { value: 0 },
    stretch: { value: 1 },
    sourceMin: { value: new Vector3(...meta.bounds[0]) },
    sourceMax: { value: new Vector3(...meta.bounds[1]) },
    band: { value: meta.band },
    pixelAngle: { value: 0 },
    moving: { value: false },
    guide: { value: new Vector4(0, 0, 0, 0) },
    tile: { value: new Vector4(0, 0, 1, 1) },
  };
  const block = new Uniform(warpData([]));
  const group = new UniformsGroup()
    .setName("Distortions")
    .setUsage(DynamicDrawUsage)
    .add(block);
  function material(layout: string) {
    return new RawShaderMaterial({
      uniformsGroups: [group],
      glslVersion: GLSL3,
      uniforms,
      vertexShader,
      fragmentShader: fragmentShader.replace("// WARP_LIBRARY", layout),
      depthWrite: false,
      depthTest: false,
    });
  }
  // One triangle covers the viewport with no diagonal seam.
  const triangle = new BufferGeometry();
  triangle.setAttribute(
    "position",
    new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  let layout = warpShader([]);
  const screen = new Mesh(triangle, material(layout));
  let pending: RawShaderMaterial | null = null;
  let ready = Promise.resolve();
  function prepare(next: string) {
    if (next === layout) return;
    layout = next;
    // Leave the composited frame and drawing buffer alone until the new
    // program is ready. Discard stale results from rapid structural edits.
    const candidate = material(layout);
    pending = candidate;
    ready = renderer
      .compileAsync(new Mesh(triangle, candidate), camera)
      .then(() => {
        if (pending !== candidate) return candidate.dispose();
        screen.material.dispose();
        screen.material = candidate;
        pending = null;
      });
  }
  screen.frustumCulled = false;

  // MSAA only sees the triangle, not the contours inside the fragment shader.
  const still = new WebGLRenderTarget(1, 1, { depthBuffer: false });
  const texel = new Vector2();
  const antialias = new FullScreenQuad(
    new ShaderMaterial({
      ...FXAAShader,
      uniforms: {
        tDiffuse: { value: still.texture },
        resolution: { value: texel },
      },
      depthTest: false,
      depthWrite: false,
    }),
  );

  function render(
    width: number,
    height: number,
    moving: boolean,
    target: WebGLRenderTarget | null,
    fullHeight = height,
  ) {
    uniforms.pixelAngle.value =
      2 / (camera.projectionMatrix.elements[5] * fullHeight);
    uniforms.moving.value = moving;
    if (moving) {
      renderer.render(screen, camera);
      return;
    }
    still.setSize(width, height);
    texel.set(1 / width, 1 / height);
    renderer.setRenderTarget(still);
    renderer.render(screen, camera);
    renderer.setRenderTarget(target);
    antialias.render(renderer);
    renderer.setRenderTarget(null);
  }
  return {
    get ready() {
      return ready;
    },
    get compiling() {
      return !!pending;
    },
    guide: uniforms.guide.value,
    setWarps({ stack, bounds, stretch }: WarpPlan) {
      prepare(warpShader(stack));
      block.value = warpData(stack);
      uniforms.boxMin.value.fromArray(bounds[0]);
      uniforms.boxMax.value.fromArray(bounds[1]);
      uniforms.stretch.value = Math.min(stretch, 1e35);
    },
    setVolume(texture: Data3DTexture, level: Level) {
      uniforms.volume.value?.dispose();
      uniforms.volume.value = texture;
      uniforms.gridMin.value.fromArray(level.gridBounds[0]);
      const extent = new Vector3(...level.gridBounds[1]).sub(
        uniforms.gridMin.value,
      );
      uniforms.inverseExtent.value.setScalar(1).divide(extent);
      uniforms.voxel.value = level.voxelSize;
    },
    draw(moving: boolean) {
      const ratio = devicePixelRatio * (moving ? 0.5 : 1);
      const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== width || canvas.height !== height)
        renderer.setSize(width, height, false);
      render(width, height, moving, null);
    },
    tile(
      x: number,
      y: number,
      w: number,
      h: number,
      width: number,
      height: number,
      target: WebGLRenderTarget,
    ) {
      const guide = uniforms.guide.value.clone();
      uniforms.guide.value.set(0, 0, 0, 0);
      uniforms.tile.value.set(
        (2 * x + w) / width - 1,
        1 - (2 * y + h) / height,
        w / width,
        h / height,
      );
      try {
        target.setSize(w, h);
        render(w, h, false, target, height);
        const rgba = new Uint8Array(w * h * 4);
        renderer.readRenderTargetPixels(target, 0, 0, w, h, rgba);
        return rgba;
      } finally {
        uniforms.tile.value.set(0, 0, 1, 1);
        uniforms.guide.value.copy(guide);
        renderer.setRenderTarget(null);
      }
    },
  };
}
