import {
  CanvasTexture,
  DirectionalLight,
  HemisphereLight,
  MathUtils,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { landmarks, type Point } from "./landmarks";
import type { Scan } from "./scan";

// These two exports have different "up" and "front" axes. Only the camera
// changes. Landmarks always stay in the unmodified file coordinate system.
const startingViews: Record<string, { up: Point; front: Point }> = {
  "womans_head.stl": { up: [0, -1, 0], front: [0, 0, -1] },
  "napoleon_fix.obj": { up: [0, 0, -1], front: [-1, 0, 0] },
};

function marker(number: number) {
  const badge = document.createElement("canvas");
  badge.width = badge.height = 64;
  const ctx = badge.getContext("2d")!;
  ctx.arc(32, 32, 29, 0, Math.PI * 2);
  ctx.fillStyle = "#9dceff";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#172634";
  ctx.stroke();
  ctx.font = "bold 40px system-ui";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#172634";
  ctx.fillText(String(number), 32, 32);
  const map = new CanvasTexture(badge);
  map.colorSpace = "srgb";
  return new Sprite(
    new SpriteMaterial({ map, transparent: true, depthWrite: false }),
  );
}

function onTap(canvas: HTMLCanvasElement, pick: (event: PointerEvent) => void) {
  let start: PointerEvent | undefined;
  canvas.addEventListener("pointerdown", (e) => {
    start =
      e.isPrimary && e.button === 0 && !e.shiftKey && !e.ctrlKey && !e.metaKey
        ? e
        : undefined;
  });
  function cancelDrag(e: PointerEvent) {
    if (
      start &&
      (start.pointerId !== e.pointerId ||
        Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) > 4)
    ) {
      start = undefined;
    }
  }
  canvas.addEventListener("pointermove", cancelDrag);
  canvas.addEventListener("pointercancel", () => {
    start = undefined;
  });
  canvas.addEventListener("pointerup", (e) => {
    cancelDrag(e);
    if (start) pick(e);
    start = undefined;
  });
}

export function createViewer(
  canvas: HTMLCanvasElement,
  onPick: (point: Point | null) => void,
) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  const scene = new Scene();
  const camera = new PerspectiveCamera(35);
  let controls: OrbitControls | undefined;
  const light = new DirectionalLight(0xfff8ee, 2.5);
  light.position.set(-3, 5, 5);
  camera.add(light, light.target);
  scene.add(camera, new HemisphereLight(0xffffff, 0xc6d0de, 1.15));

  const markers = landmarks.map((_, i) => marker(i + 1));
  scene.add(...markers);
  let scan: Scan | undefined;
  let points: Point[] = [];

  function draw() {
    camera.updateMatrixWorld();
    const unitsPerPixel =
      (2 * Math.tan(MathUtils.degToRad(camera.fov / 2))) / canvas.clientHeight;
    markers.forEach((sprite, i) => {
      const point = points[i];
      sprite.visible = !!point;
      if (!point) return;
      sprite.position.fromArray(point);
      const depth = -sprite.position
        .clone()
        .applyMatrix4(camera.matrixWorldInverse).z;
      sprite.scale.setScalar(20 * unitsPerPixel * depth);
      // Lift the badge toward the camera along the pick ray so the surface
      // doesn't cut through it. The far side stays hidden by the mesh.
      sprite.position.lerp(camera.position, 12 * unitsPerPixel);
    });
    renderer.render(scene, camera);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    draw();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  function frame() {
    if (!scan) return;
    const { bounds, name } = scan;
    const view = startingViews[name.toLowerCase()];
    const center = bounds.getCenter(new Vector3());
    const front = new Vector3().fromArray(view?.front ?? [0, 0, 1]).normalize();
    camera.up.fromArray(view?.up ?? [0, 1, 0]);
    camera.position.copy(center).add(front);
    camera.lookAt(center);
    camera.updateMatrixWorld();
    const size = bounds
      .clone()
      .applyMatrix4(camera.matrixWorldInverse)
      .getSize(new Vector3());
    const radius = size.length() / 2;
    const halfFov = MathUtils.degToRad(camera.fov / 2);
    const distance =
      (0.56 * Math.max(size.x / camera.aspect, size.y)) / Math.tan(halfFov) +
      size.z / 2;
    camera.position.copy(center).addScaledVector(front, distance);
    // OrbitControls takes its orbit axis from camera.up at construction.
    controls?.dispose();
    controls = new OrbitControls(camera, canvas);
    controls.target.copy(center);
    controls.zoomToCursor = true;
    camera.near = radius / 1000;
    camera.far = radius * 100;
    controls.minDistance = radius / 50;
    controls.maxDistance = radius * 50;
    camera.updateProjectionMatrix();
    controls.update();
    controls.addEventListener("change", draw);
    draw();
  }

  const ray = new Raycaster();
  onTap(canvas, (e) => {
    if (!scan || points.length === markers.length) return;
    const rect = canvas.getBoundingClientRect();
    const pointer = new Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((e.clientY - rect.top) / rect.height) * 2,
    );
    ray.setFromCamera(pointer, camera);
    ray.near = camera.near;
    ray.far = camera.far;
    const [hit] = ray.intersectObject(scan.surface);
    onPick(hit ? hit.point.toArray() : null);
  });

  return {
    frame,
    setScan(next: Scan) {
      if (scan) {
        scene.remove(scan.surface);
        scan.dispose();
      }
      scan = next;
      points = [];
      scene.add(scan.surface);
      frame();
    },
    showPoints(next: Point[]) {
      points = next;
      draw();
    },
  };
}
