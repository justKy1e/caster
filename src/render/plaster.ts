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
  WebGLRenderer,
  WebGLRenderTarget,
  type PerspectiveCamera,
} from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { FXAAShader } from "three/addons/shaders/FXAAShader.js";
import type { WarpPlan } from "../warp/maps";
import { warpShader } from "../warp/shader";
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
  };
  const material = new RawShaderMaterial({
    glslVersion: GLSL3,
    uniforms,
    vertexShader,
    fragmentShader: fragmentShader.replace("// WARP_LIBRARY", warpShader([])),
    depthWrite: false,
    depthTest: false,
  });
  // One triangle covers the viewport with no diagonal seam.
  const triangle = new BufferGeometry();
  triangle.setAttribute(
    "position",
    new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  const screen = new Mesh(triangle, material);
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

  return {
    setWarps({ stack, bounds, stretch }: WarpPlan) {
      const source = fragmentShader.replace(
        "// WARP_LIBRARY",
        warpShader(stack),
      );
      if (material.fragmentShader !== source) {
        // Release the old program when replacing a stack in the address bar.
        material.dispose();
        material.fragmentShader = source;
        material.needsUpdate = true;
      }
      uniforms.boxMin.value.fromArray(bounds[0]);
      uniforms.boxMax.value.fromArray(bounds[1]);
      uniforms.stretch.value = stretch;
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
      uniforms.pixelAngle.value =
        2 / (camera.projectionMatrix.elements[5] * height);
      uniforms.moving.value = moving;
      if (moving) {
        renderer.render(screen, camera);
        return;
      }
      still.setSize(width, height);
      texel.set(1 / width, 1 / height);
      renderer.setRenderTarget(still);
      renderer.render(screen, camera);
      renderer.setRenderTarget(null);
      antialias.render(renderer);
    },
  };
}
