import "./ui/shell.css";
import "./ui/distort.css";
import {
  readScene,
  sceneHash,
  activeWarps,
  orderedWarps,
  type Point,
  type SceneState,
} from "./state/scene";
import { planWarps } from "./warp/maps";
import {
  cameraButtons,
  setupPanel,
  showHeads,
  updateHead,
} from "./ui/inspection";
import { distortionPanel } from "./ui/stacks";
import { toolbar } from "./ui/toolbar";
import { pullTool } from "./ui/pull";
import { createEditor } from "./state/editor";
import { pick, sampler } from "./sdf/pick";
import { savePng } from "./export/png";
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
  const maxSize = gl.getParameter(gl.MAX_3D_TEXTURE_SIZE);
  const heads = await catalog();
  let scene: SceneState;
  try {
    scene = readScene(location.hash, options.head);
  } catch (error) {
    scene = readScene("", options.head);
    message((error as Error).message);
  }
  const scans = await Promise.all(
    heads.map(async (head) => ({ head, meta: await metadata(head) })),
  );
  function scan() {
    const current = scans.find((s) => s.head.id === scene.head);
    if (!current) throw new Error("No head scans are available.");
    return current;
  }
  const orbit = createCamera(canvas, scan().meta);
  const plaster = createPlaster(canvas, gl, scan().meta, orbit.camera);
  let sample: ReturnType<typeof sampler> | undefined;
  let resolution = 0,
    generation = 0;
  let loadedHead = "";
  let plan = planWarps(scan().meta.bounds, []);
  const frames = createFrames(
    (moving) => {
      if (plaster.compiling || !resolution) return false;
      plaster.draw(moving);
      canvas.dataset.quality = moving ? "moving" : "full";
      canvas.dataset.resolution = String(resolution);
    },
    options.stats ? reportStats : undefined,
  );

  let fromHash = false;
  const editor = createEditor(scene, () => refresh(!fromHash));
  const panel = distortionPanel(editor, live, message);
  const pull = pullTool(canvas, orbit.camera, editor, {
    pick: (ray) =>
      sample && !plaster.compiling
        ? pick(ray, plan, sample, scan().meta.band)
        : null,
    radius: (): number => tools.size(),
    input: live,
    select: (id, index) => {
      panel.select(id, index);
      requestAnimationFrame(panel.reveal);
    },
    message,
  });
  const tools = toolbar(editor, {
    tool(on) {
      orbit.setPull(on);
      pull.set(on);
    },
    resize: pull.resize,
    cancel: pull.cancel,
    save: (name) => savePng(canvas, plaster, name),
    message,
  });
  showHeads(heads, scan().head, (id) =>
    editor.change(() => {
      scene.head = id;
    }),
  );
  const mark = cameraButtons((view) =>
    editor.change(() => {
      orbit.select(view);
      scene.camera =
        typeof view === "number" ? view + 1 : (view ?? orbit.pose());
    }),
  );
  let orbiting = false;
  orbit.onMove(() => {
    editor.begin();
    orbiting = true;
    mark(null);
    scene.camera = orbit.pose();
    frames.interact();
  });
  orbit.onEnd(() => {
    if (!orbiting) return;
    orbiting = false;
    editor.commit();
  });

  function layout() {
    const { meta } = scan();
    plan = planWarps(meta.bounds, activeWarps(scene));
    orbit.setPlan(plan);
    // Disabled and zero-strength slots remain in the GPU layout.
    plaster.setWarps({ ...plan, stack: orderedWarps(scene) });
  }
  function live(guide?: Point, offset = 0) {
    scene.camera = orbit.pose();
    layout();
    mark(null);
    plaster.guide.set(...(guide ?? ([0, 0, 0] as Point)), offset);
    frames.interact();
  }
  function ready() {
    tools.update(!plaster.compiling && resolution === options.levels.at(-1));
    if (resolution) frames.refresh();
  }
  function refresh(write: boolean) {
    if (write) {
      const url = new URL(location.href);
      if (url.searchParams.has("head"))
        url.searchParams.set("head", scene.head);
      url.hash = sceneHash(scene);
      history.replaceState(null, "", url);
    }
    const { head, meta } = scan();
    const switching = loadedHead !== head.id;
    if (switching) {
      resolution = 0;
      sample = undefined;
      loadedHead = head.id;
      orbit.setHead(meta);
      updateHead(head);
      levelLabel.value = "";
      delete canvas.dataset.resolution;
    }
    if (canvas.dataset.quality !== "moving") canvas.dataset.quality = "pending";
    plaster.guide.set(0, 0, 0, 0);
    layout();
    mark(orbit.restore(scene.camera));
    panel.render();
    ready();
    if (plaster.compiling) plaster.ready.then(ready).catch(fail);
    if (switching) {
      const token = ++generation;
      loadHead(token).catch((error) => {
        if (token === generation) fail(error);
      });
    }
  }
  window.addEventListener("hashchange", () => {
    try {
      const next = readScene(location.hash, options.head);
      fromHash = true;
      try {
        editor.change(() => Object.assign(scene, next));
      } finally {
        fromHash = false;
      }
    } catch (error) {
      message((error as Error).message);
    }
  });
  refresh(false);
  function resize() {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    orbit.resize();
    if (resolution) frames.refresh();
  }
  new ResizeObserver(resize).observe(canvas);
  window.addEventListener("resize", resize);

  async function loadHead(token: number) {
    const { head, meta } = scan();
    for (const size of options.levels) {
      const level = meta.levels.find((l) => l.resolution === size);
      if (!level || Math.max(...level.dimensions) > maxSize)
        throw new Error(`The ${size} volume is unavailable on this device.`);
      const label = size === 128 ? "Preview" : "Loading " + size;
      progress.value = label + "…";
      const texture = await loadVolume(head, level, (fraction) => {
        if (token !== generation) return;
        progress.value =
          fraction === 1
            ? "Preparing " + size + "…"
            : `${label} · ${Math.floor(100 * fraction)}%`;
      });
      // A quick switch or undo can outlive an earlier download.
      while (token === generation && plaster.compiling) await plaster.ready;
      if (token !== generation) {
        texture.dispose();
        return;
      }
      plaster.setVolume(texture, level);
      sample = sampler(texture, level, meta);
      resolution = size;
      ready();
      await nextFrame();
      if (token !== generation) return;
      levelLabel.value = size === 128 ? "Preview · 128" : "Volume " + size;
      progress.value = "";
      if (size === 128) await nextFrame();
      if (token !== generation) return;
    }
  }
}
let noticeTimer = 0;
function message(text: string) {
  const notice = document.querySelector<HTMLOutputElement>("#notice")!;
  notice.value = text;
  notice.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => (notice.hidden = true), 3200);
}
function fail(error: Error) {
  console.error(error);
  const text = error.message || "Could not load the head.";
  if (canvas.dataset.resolution) progress.value = text;
  else {
    progress.value = "";
    alert.textContent = text;
    alert.hidden = false;
  }
}
start().catch(fail);
