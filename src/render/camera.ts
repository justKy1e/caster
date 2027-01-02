import { PerspectiveCamera, Vector3 } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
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
    const depth =
      selected === "lips"
        ? meta.landmarks.mouthCenter[2]
        : selected === "eyes"
          ? 0
          : center.z;
    return frameHeight() / (2 * tangent()) + depth - center.z;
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
      selected === null ? visibleHeight / (2 * tangent()) : framedDistance(),
    );
  }

  function select(view: View | null) {
    selected = view;
    const direction = camera.position.clone().sub(orbit.target).normalize();
    orbit.target.copy(center);
    if (typeof view === "string") {
      direction.set(0, 0, 1);
      if (view === "eyes") orbit.target.set(0, 0, 0);
      else orbit.target.fromArray(meta.landmarks.mouthCenter);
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
    place(direction, framedDistance());
  }
  resize();
  select(0);

  return {
    camera,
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
