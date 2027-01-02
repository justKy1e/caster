import "./ui/shell.css";
import {
  readScene,
  sceneHash,
  activeWarps,
  type SceneState,
} from "./state/scene";
import { planWarps } from "./warp/maps";
import { cameraButtons, setupPanel, showHeads } from "./ui/inspection";
import { showStacks } from "./ui/stacks";
import { createCamera } from "./render/camera";
import { createFrames } from "./render/frames";
import { createPlaster } from "./render/plaster";
import { catalog, metadata, loadVolume, selection } from "./sdf/volume";

const canvas = document.querySelector("canvas")!;
const progress = document.querySelector<HTMLOutputElement>("#progress")!;
const stats = document.querySelector<HTMLOutputElement>("#stats")!;
const alert = document.querySelector<HTMLElement>("[role=alert]")!;
const levelLabel = document.querySelector<HTMLOutputElement>("#level")!;
const options = selection(new URLSearchParams(location.search));

function reportStats(ms?: number) {
  const timing = ms
    ? `${(1000 / ms).toFixed(1)} fps · ${ms.toFixed(1)} ms · `
    : "";
  stats.value = timing + `${canvas.width} × ${canvas.height}`;
  stats.hidden = false;
}

const nextFrame = () => new Promise(requestAnimationFrame);

async function start() {
  setupPanel();
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    depth: false,
    stencil: false,
    antialias: false,
  });
  if (!gl || !gl.texImage3D || gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) < 128) {
    alert.hidden = false;
    return;
  }
  canvas.addEventListener("webglcontextlost", () => {
    alert.textContent = "The graphics context was lost. Reload to continue.";
    alert.hidden = false;
  });
  progress.value = "Loading heads…";
  const heads = await catalog();
  let scene: SceneState;
  try {
    scene = readScene(location.hash, options.head);
  } catch (error) {
    // A bad initial fragment should be recoverable by editing the URL again.
    window.addEventListener("hashchange", () => location.reload(), {
      once: true,
    });
    throw error;
  }
  const head = heads.find((h) => h.id === scene.head);
  if (!head) throw new Error("No head scans are available.");
  showHeads(heads, head, (id) => {
    const url = new URL(location.href);
    url.searchParams.set("head", id);
    if (url.hash) url.hash = sceneHash({ ...scene, head: id });
    location.assign(url);
  });
  const meta = await metadata(head);
  const orbit = createCamera(canvas, meta);
  const plaster = createPlaster(canvas, gl, meta, orbit.camera);
  let resolution = 0;
  const frames = createFrames(
    (moving) => {
      plaster.draw(moving);
      canvas.dataset.quality = moving ? "moving" : "full";
      canvas.dataset.resolution = String(resolution);
    },
    options.stats ? reportStats : undefined,
  );
  let saveTimer = 0;
  function saveView() {
    history.replaceState(null, "", sceneHash(scene));
  }
  const mark = cameraButtons((view) => {
    clearTimeout(saveTimer);
    orbit.select(view);
    scene.camera = typeof view === "number" ? view + 1 : (view ?? orbit.pose());
    saveView();
    if (resolution) frames.refresh();
  });
  orbit.onMove(() => {
    mark(null);
    scene.camera = orbit.pose();
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(saveView, 180);
    frames.interact();
  });
  function applyScene(next: SceneState) {
    const plan = planWarps(meta.bounds, activeWarps(next));
    plaster.setWarps(plan);
    scene = next;
    showStacks(scene, (reordered) => {
      clearTimeout(saveTimer);
      applyScene(reordered);
      history.pushState(null, "", sceneHash(reordered));
    });
    mark(orbit.restore(scene.camera, plan));
    if (resolution) frames.refresh();
  }
  window.addEventListener("hashchange", () => {
    clearTimeout(saveTimer);
    try {
      const next = readScene(location.hash, options.head);
      if (!alert.hidden || next.head !== scene.head) {
        location.reload();
        return;
      }
      applyScene(next);
      progress.value = "";
    } catch (error) {
      progress.value = (error as Error).message;
    }
  });
  applyScene(scene);
  function resize() {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    orbit.resize();
    if (resolution) frames.refresh();
  }
  new ResizeObserver(resize).observe(canvas);
  window.addEventListener("resize", resize);

  for (const size of options.levels) {
    const level = meta.levels.find((l) => l.resolution === size);
    if (
      !level ||
      Math.max(...level.dimensions) > gl.getParameter(gl.MAX_3D_TEXTURE_SIZE)
    ) {
      throw new Error(`The ${size} volume is unavailable on this device.`);
    }
    const label = size === 128 ? "Preview" : "Loading " + size;
    progress.value = label + "…";
    const texture = await loadVolume(head, level, (fraction) => {
      progress.value =
        fraction === 1
          ? "Preparing " + size + "…"
          : `${label} · ${Math.floor(100 * fraction)}%`;
    });
    plaster.setVolume(texture, level);
    resolution = size;
    frames.refresh();
    await nextFrame();
    levelLabel.value = size === 128 ? "Preview · 128" : "Volume " + size;
    progress.value = "";
    // Let the preview reach the compositor before requesting the larger file.
    if (size === 128) await nextFrame();
  }
}
start().catch((error: Error) => {
  console.error(error);
  const message = error.message || "Could not load the head.";
  if (canvas.dataset.resolution) progress.value = message;
  else {
    progress.value = "";
    alert.textContent = message;
    alert.hidden = false;
  }
});
