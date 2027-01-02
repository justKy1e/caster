import {
  Plane,
  Raycaster,
  Vector2,
  Vector3,
  type PerspectiveCamera,
  type Ray,
} from "three";
import {
  makePull,
  stackLimit,
  stackOf,
  type Point,
  type StackId,
} from "../state/scene";
import type { Editor } from "../state/editor";

type Stroke = {
  pointer: number;
  center: Point;
  plane: Plane;
  stack: StackId;
  index: number;
  start: Vector2;
  changed: boolean;
};

export function pullTool(
  canvas: HTMLCanvasElement,
  camera: PerspectiveCamera,
  editor: Editor,
  actions: {
    pick: (ray: Ray) => Point | null;
    radius: () => number;
    input: () => void;
    select: (id: StackId, index: number) => void;
    message: (text: string) => void;
  },
) {
  const ring = document.querySelector<HTMLElement>("#ring")!;
  const raycaster = new Raycaster();
  const pointers = new Set<number>();
  const { scene } = editor;
  let enabled = false,
    stroke: Stroke | undefined,
    last: PointerEvent | undefined;
  function ray(e: PointerEvent) {
    const box = canvas.getBoundingClientRect();
    camera.updateMatrixWorld();
    const x = (2 * (e.clientX - box.left)) / box.width - 1;
    const y = 1 - (2 * (e.clientY - box.top)) / box.height;
    raycaster.setFromCamera(new Vector2(x, y), camera);
    return raycaster.ray;
  }
  function brush(e: PointerEvent, point: Point | null) {
    ring.hidden = !point;
    if (!point) return;
    const box = canvas.getBoundingClientRect();
    const depth = -new Vector3(...point).applyMatrix4(camera.matrixWorldInverse)
      .z;
    // Project the brush diameter onto the same plane as the grab.
    const size =
      (box.height * camera.projectionMatrix.elements[5] * actions.radius()) /
      depth;
    ring.style.width = ring.style.height = size + "px";
    ring.style.left = e.clientX - box.left + "px";
    ring.style.top = e.clientY - box.top + "px";
  }
  function cancel() {
    const old = stroke;
    stroke = undefined;
    ring.hidden = true;
    if (old?.changed) editor.cancel();
  }
  // OrbitControls tracks the same pointers. In Pull mode its one-finger
  // action is disabled and the second finger takes over for orbit + pinch.
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      pointers.add(e.pointerId);
      if (!enabled) return;
      if (pointers.size > 1 || e.button !== 0) {
        cancel();
        return;
      }
      const center = actions.pick(ray(e));
      brush(e, center);
      if (!center) return;
      const stack = scene.warps.length ? "global" : scene.head;
      const index = stackOf(scene, stack).length;
      if (index >= stackLimit) {
        actions.message("Stack full · Delete a distortion to pull again.");
        return;
      }
      const plane = new Plane().setFromNormalAndCoplanarPoint(
        camera.getWorldDirection(new Vector3()),
        new Vector3(...center),
      );
      stroke = {
        pointer: e.pointerId,
        plane,
        center,
        stack,
        index,
        start: new Vector2(e.clientX, e.clientY),
        changed: false,
      };
    },
    true,
  );

  function move(e: PointerEvent) {
    last = e;
    if (!enabled) return;
    if (!stroke) {
      if (pointers.size === 0) brush(e, actions.pick(ray(e)));
      return;
    }
    if (stroke.pointer !== e.pointerId) return;
    const { plane, center, stack, index, start } = stroke;
    if (
      !stroke.changed &&
      start.distanceTo(new Vector2(e.clientX, e.clientY)) < 1
    )
      return;
    const end = ray(e).intersectPlane(plane, new Vector3());
    if (!end) return;
    brush(e, center);
    const delta = end.sub(new Vector3(...center)).toArray();
    editor.begin();
    stackOf(scene, stack)[index] = makePull(center, delta, actions.radius());
    stroke.changed = true;
    actions.input();
  }
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", (e) => {
    if (stroke?.pointer === e.pointerId) {
      move(e);
      const { changed, stack, index } = stroke;
      stroke = undefined;
      if (changed) {
        actions.select(stack, index);
        editor.commit();
      }
    }
    pointers.delete(e.pointerId);
    if (e.pointerType === "touch") ring.hidden = true;
  });
  canvas.addEventListener("pointercancel", (e) => {
    pointers.delete(e.pointerId);
    cancel();
  });
  canvas.addEventListener("pointerleave", () => {
    last = undefined;
    if (!stroke) ring.hidden = true;
  });
  canvas.addEventListener(
    "wheel",
    (e) => {
      if (stroke) {
        e.preventDefault();
        e.stopImmediatePropagation();
      } else ring.hidden = true;
    },
    { capture: true, passive: false },
  );
  function resize() {
    if (last && !stroke && !pointers.size) move(last);
  }
  return {
    cancel,
    resize,
    set(on: boolean) {
      cancel();
      enabled = on;
      canvas.classList.toggle("pull", on);
      resize();
    },
  };
}
