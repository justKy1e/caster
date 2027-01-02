import { MOUSE, TOUCH, PerspectiveCamera, Vector3 } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { forwardPoint, type WarpPlan } from "../warp/maps";
import type { Camera, Point } from "../state/scene";
import type { Metadata } from "../sdf/volume";

// Azimuth and elevation in degrees, measured from the front of the cast.
export const views = [
  ["Front", 0, 0],
  ["¾ left", 42, 0],
  ["¾ right", -42, 0],
  ["Profile left", 90, 0],
  ["Profile right", -90, 0],
  ["From below", 0, -32],
  ["From above", 0, 32],
] as const;

export type View = number | "eyes" | "lips";

export function createCamera(canvas: HTMLCanvasElement, meta: Metadata) {
  const camera = new PerspectiveCamera(20, 1, 0.1, 500);
  camera.filmGauge = 36;
  const orbit = new OrbitControls(camera, canvas);
  orbit.rotateSpeed = 0.58;
  orbit.minDistance = 19;
  orbit.maxDistance = 400;
  orbit.zoomToCursor = true;

  const center = new Vector3(0, -1.6, -8.6);
  let plan: WarpPlan | undefined;
  let detailDepth = 0;
  let selected: View | null = 0;
  let adjusting = false;

  function frameHeight() {
    if (selected === "eyes") return Math.max(6.5, 13 / camera.aspect);
    if (selected === "lips") return Math.max(5.2, 9 / camera.aspect);
    const tilted = selected === 5 || selected === 6;
    return Math.max(tilted ? 38 : 34.5, 30 / camera.aspect);
  }

  // At the look-at plane, height = 2 * distance * tan(vertical FOV / 2).
  const tangent = () => Math.tan((camera.fov * Math.PI) / 360);
  function framedDistance() {
    // Keep the pivot inside the cast even for close-ups. The feature sits
    // in front of that pivot, so measure the framing at the feature plane.
    const distance = frameHeight() / (2 * tangent());
    if (typeof selected === "string") return distance + detailDepth - center.z;
    return distance;
  }
  function fit(direction: Vector3, distance: number) {
    if (!plan?.stack.length || typeof selected === "string") return distance;
    // Each swept corner must project inside both sides of the frustum.
    const right = new Vector3().crossVectors(camera.up, direction).normalize();
    const up = new Vector3().crossVectors(direction, right);
    for (const [x] of plan.bounds)
      for (const [, y] of plan.bounds)
        for (const [, , z] of plan.bounds) {
          const d = new Vector3(x, y, z).sub(orbit.target);
          const half = Math.max(
            Math.abs(d.dot(right)) / camera.aspect,
            Math.abs(d.dot(up)),
          );
          distance = Math.max(
            distance,
            d.dot(direction) + (1.02 * half) / tangent(),
          );
        }
    orbit.maxDistance = Math.max(400, 2 * distance);
    return distance;
  }
  function place(direction: Vector3, distance: number) {
    adjusting = true;
    camera.position.copy(orbit.target).addScaledVector(direction, distance);
    orbit.update();
    adjusting = false;
  }

  function resize() {
    const visibleHeight = 2 * orbit.getDistance() * tangent();
    const direction = camera.position.clone().sub(orbit.target).normalize();
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    camera.setFocalLength(85);
    place(
      direction,
      selected === null
        ? visibleHeight / (2 * tangent())
        : fit(direction, framedDistance()),
    );
  }

  function select(view: View | null) {
    selected = view;
    const direction = camera.position.clone().sub(orbit.target).normalize();
    orbit.target.copy(center);
    if (typeof view === "string") {
      direction.set(0, 0, 1);
      const feature: Point =
        view === "eyes" ? [0, 0, 0] : meta.landmarks.mouthCenter;
      orbit.target.fromArray(forwardPoint(feature, plan?.stack ?? []));
      detailDepth = orbit.target.z;
      orbit.target.z = center.z;
    } else if (view !== null) {
      const [, yaw, pitch] = views[view];
      if (pitch < 0) orbit.target.y -= 1;
      direction.setFromSphericalCoords(
        1,
        ((90 - pitch) * Math.PI) / 180,
        (yaw * Math.PI) / 180,
      );
    }
    place(direction, fit(direction, framedDistance()));
  }
  resize();
  select(0);

  return {
    camera,
    setHead(next: Metadata) {
      meta = next;
    },
    setPull(on: boolean) {
      orbit.mouseButtons.LEFT = on ? null : MOUSE.ROTATE;
      orbit.mouseButtons.RIGHT = on ? MOUSE.ROTATE : MOUSE.PAN;
      orbit.touches.ONE = on ? null : TOUCH.ROTATE;
      orbit.touches.TWO = on ? TOUCH.DOLLY_ROTATE : TOUCH.DOLLY_PAN;
    },
    onEnd(callback: () => void) {
      orbit.addEventListener("end", callback);
    },
    pose: () => ({
      position: camera.position.toArray(),
      target: orbit.target.toArray(),
    }),
    setPlan(next: WarpPlan) {
      plan = next;
      if (plan.stack.length)
        center
          .fromArray(plan.bounds[0])
          .add(new Vector3(...plan.bounds[1]))
          .multiplyScalar(0.5);
      else center.set(0, -1.6, -8.6);
    },
    restore(view: Camera) {
      if (typeof view === "object") {
        selected = null;
        orbit.target.fromArray(view.target);
        const d = new Vector3(...view.position).sub(orbit.target);
        const length = d.length();
        place(d.normalize(), length);
        return null;
      }
      const preset = typeof view === "number" ? view - 1 : view;
      select(preset);
      return preset;
    },
    select,
    resize,
    onMove(callback: () => void) {
      orbit.addEventListener("change", () => {
        if (!adjusting) {
          selected = null;
          callback();
        }
      });
    },
  };
}
