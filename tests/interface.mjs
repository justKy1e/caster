import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { ready } from "./render.mjs";
import { closestHit, watchPrograms } from "./track.mjs";

const folder = "shots/interface";
const scene = (page) =>
  JSON.parse(decodeURIComponent(new URL(page.url()).hash.slice(1)));
const counts = (page) => page.evaluate(() => globalThis.programs);
const range = (page, name) => page.getByRole("slider", { name, exact: true });
const number = (page, name) =>
  page.getByRole("spinbutton", { name: name + " value", exact: true });
const click = (page, name) =>
  page.getByRole("button", { name, exact: true }).click();
async function shot(page, name) {
  await ready(page, 256);
  await page.screenshot({ path: folder + "/" + name + ".png" });
  console.log("Captured", name);
}
function collectErrors(page) {
  const errors = [];
  page.setDefaultTimeout(180000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  return errors;
}
async function slide(page, label, start, end, shift = false) {
  const field = range(page, label);
  await field.scrollIntoViewIfNeeded();
  const { x, y, width, height } = await field.boundingBox();
  const move = (t, steps = 1) =>
    page.mouse.move(x + 6 + (width - 12) * t, y + height / 2, { steps });
  if (shift) await page.keyboard.down("Shift");
  await move(start);
  await page.mouse.down();
  await move(end, 3);
  await page.mouse.up();
  if (shift) await page.keyboard.up("Shift");
}
async function type(page, label, value) {
  const field = number(page, label);
  await field.fill(String(value));
  await field.press("Enter");
}
async function download(page) {
  const canvas = await page.locator("canvas").boundingBox();
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#save").click(),
  ]);
  const bytes = await readFile(await file.path());
  assert.match(file.suggestedFilename(), /^caster-.+\.png$/);
  assert.equal(bytes.toString("ascii", 1, 4), "PNG");
  assert.equal(bytes.readUInt32BE(16), canvas.width * 2);
  assert.equal(bytes.readUInt32BE(20), canvas.height * 2);
  assert.ok(bytes.length > 120000);
  console.log(
    "PNG",
    bytes.readUInt32BE(16),
    bytes.readUInt32BE(20),
    bytes.length,
  );
  await file.saveAs(folder + "/export.png");
}

export async function checkPull(browser, url) {
  await mkdir(folder, { recursive: true });
  const page = await browser.newPage({
    viewport: { width: 1110, height: 836 },
  });
  const errors = collectErrors(page);
  await page.addInitScript(watchPrograms);
  try {
    await page.goto(url);
    await ready(page, 256);
    const before = await counts(page);
    assert.ok(before.compiles >= 4 && before.links >= 2);
    const { landmarks } = JSON.parse(
      await readFile("public/heads/napoleon/meta.json", "utf8"),
    );
    const nose = await page.evaluate(closestHit, landmarks.noseTip);
    assert.ok(nose.cm < 0.12);
    await page.keyboard.press("g");
    await page.mouse.move(nose.x, nose.y);
    await page.keyboard.press("]");
    assert.equal(await number(page, "Brush size").inputValue(), "5");
    await page.keyboard.press("[");
    await page.locator("#ring").waitFor();
    await shot(page, "brush");
    const goal = { x: nose.x + 62, y: nose.y - 17 };
    await page.mouse.down();
    await page.mouse.move(goal.x, goal.y, { steps: 5 });
    await page.mouse.up();
    await shot(page, "pull");
    const first = scene(page);
    const stroke = first.headWarps.napoleon[0];
    const landed = await page.evaluate(closestHit, stroke.center);
    const error = Math.hypot(landed.x - goal.x, landed.y - goal.y);
    console.log("GPU nose landing", { nose, goal, landed, error });
    assert.ok(landed.cm < 0.1 && error <= 3);
    assert.equal(stroke.region.softness, stroke.region.radius);
    assert.ok(stroke.region.radius >= 1.75 * stroke.distance);
    await page.evaluate(() => (globalThis.track = false));
    assert.deepEqual(await counts(page), before);
    await slide(page, "Strength", 1, 0.8);
    await shot(page, "strength");
    const changed = scene(page);
    assert.ok(Math.abs(changed.headWarps.napoleon[0].strength - 0.6) < 0.03);
    await page.keyboard.press("z");
    assert.deepEqual(scene(page), first);
    await page.keyboard.press("Shift+z");
    assert.deepEqual(scene(page), changed);
    await click(page, "Delete Pull");
    assert.equal(scene(page).headWarps.napoleon.length, 0);
    await shot(page, "deleted");
    await page.keyboard.press("Control+z");
    assert.deepEqual(scene(page), changed);
    await page.locator("#stack-napoleon .expand").click();
    await type(page, "Strength", 100);
    await page.mouse.move(goal.x, goal.y);
    await page.mouse.down();
    await page.mouse.move(goal.x + 18, goal.y + 28, { steps: 3 });
    await page.mouse.up();
    await shot(page, "two-pulls");
    const second = scene(page).headWarps.napoleon[1];
    assert.ok(
      Math.abs(second.center[2] - stroke.center[2]) < 0.06,
      "second pick should hit the first pulled tip",
    );
    await type(page, "Depth", 7.5);
    assert.equal(scene(page).headWarps.napoleon[1].region.radius, 7.5);
    await slide(page, "Size", 0.1, 0.5, true);
    const size = scene(page).headWarps.napoleon[1].radius;
    assert.ok(size > 5 && size < 6, "Shift should adjust size in tenths");
    await ready(page, 256);
    console.log("Compile and link counts", before, await counts(page));
    assert.deepEqual(await counts(page), before);
    await download(page);
    await page.mouse.move(nose.x, nose.y);
    await page.mouse.down({ button: "right" });
    await page.mouse.move(nose.x + 58, nose.y + 8, { steps: 2 });
    await page.mouse.up({ button: "right" });
    await ready(page, 256);
    assert.equal(scene(page).headWarps.napoleon.length, 2);
    assert.notDeepEqual(scene(page).camera, first.camera);
    console.log("Right drag camera", scene(page).camera);
    await page.keyboard.press("v");
    await page.locator("#reset").click();
    assert.equal(scene(page).headWarps.napoleon.length, 0);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
async function add(page, type, shared = false) {
  await page.locator("#add").click();
  if (shared) await page.locator("#shared").check();
  await page
    .locator("#types")
    .getByRole("button", { name: type, exact: true })
    .click();
}

export async function checkPanels(browser, url) {
  const page = await browser.newPage({
    viewport: { width: 1040, height: 854 },
  });
  const errors = collectErrors(page);
  try {
    await page.goto(url);
    await shot(page, "undistorted");
    await click(page, "Add distortion");
    await shot(page, "add");
    await page.keyboard.press("Escape");
    for (const [key, name] of Object.entries({
      twist: "Twist",
      ripple: "Ripple",
      drag: "Drag",
      bend: "Bend",
      bulge: "Bulge / pinch",
      slice: "Slice offset",
    })) {
      await add(page, name);
      assert.equal(await number(page, "Strength").inputValue(), "50");
      assert.equal(scene(page).headWarps.napoleon[0].type, key);
      await shot(page, key);
      if (key !== "slice") await click(page, "Reset");
    }
    const where = page.getByRole("combobox", { name: "Where", exact: true });
    const height = range(page, "Height");
    const { x, y, width, height: h } = await height.boundingBox();
    await page.mouse.move(x + width / 2, y + h / 2);
    await page.mouse.down();
    await page.mouse.move(x + width / 2 + 4, y + h / 2, { steps: 2 });
    await shot(page, "guide");
    await page.mouse.up();
    await height.dblclick();
    assert.equal(await number(page, "Height").inputValue(), "-1");
    await where.selectOption("band");
    await type(page, "Edge wobble", 0.7);
    await shot(page, "band");
    await where.selectOption("sphere");
    await shot(page, "sphere");
    await where.selectOption("half-space");
    await shot(page, "one-side");
    await checkDuplicate(page);
    await click(page, "Reset");
    await page.locator("#head").selectOption("womans-head");
    await ready(page, 256);
    for (const key of ["soft-twist", "ripple", "nose-pull", "half-slice"]) {
      await page.locator("#preset").selectOption(key);
      await shot(page, "preset-" + key);
    }
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

export async function checkTablet(browser, url) {
  const page = await browser.newPage({
    viewport: { width: 1194, height: 834 },
    isMobile: true,
    hasTouch: true,
  });
  const errors = collectErrors(page);
  const session = await page.context().newCDPSession(page);
  const touch = (type, ...points) =>
    session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });
  const pen = (type, x, y, buttons) =>
    session.send("Input.dispatchMouseEvent", {
      type,
      x,
      y,
      pointerType: "pen",
      button: "left",
      buttons,
      clickCount: 1,
      force: buttons ? 0.6 : 0,
    });
  try {
    await page.goto(url);
    await ready(page, 256);
    const mark = await page.evaluate(
      () => (globalThis.documentMark = performance.timeOrigin),
    );
    await page.locator("#pull").tap();
    await touch("touchStart", [436, 470]);
    await touch("touchMove", [483, 478]);
    await touch("touchEnd");
    await shot(page, "ipad-landscape");
    assert.equal(scene(page).headWarps.napoleon.length, 1);
    // A second finger arriving after the start of a pull must cancel that
    // tentative edit, then rotate and zoom with no further marks.
    await touch("touchStart", [440, 435]);
    await touch("touchMove", [464, 425]);
    await touch("touchStart", [464, 425], [330, 440]);
    await touch("touchMove", [520, 418], [366, 425]);
    await touch("touchEnd");
    await ready(page, 256);
    assert.equal(scene(page).headWarps.napoleon.length, 1);
    assert.ok(Math.abs(scene(page).camera.position[0]) > 1);
    await pen("mousePressed", 437, 430, 1);
    await pen("mouseMoved", 415, 402, 1);
    await pen("mouseReleased", 415, 402, 0);
    await ready(page, 256);
    assert.equal(scene(page).headWarps.napoleon.length, 2);
    await add(page, "Ripple", true);
    await ready(page, 256);
    await pen("mousePressed", 437, 430, 1);
    await pen("mouseMoved", 460, 410, 1);
    await pen("mouseReleased", 460, 410, 0);
    await ready(page, 256);
    assert.deepEqual(
      scene(page).warps.map((w) => w.type),
      ["ripple", "drag"],
    );
    await page.locator("#stack-global .expand").last().click();
    await page.locator("aside").evaluate((el) => (el.scrollTop = 0));
    await shot(page, "global");
    await page.locator("#head").selectOption("womans-head");
    await shot(page, "switch-head");
    assert.equal(
      await page.evaluate(() => globalThis.documentMark),
      mark,
      "head switch reloaded the page",
    );
    assert.equal(scene(page).head, "womans-head");
    assert.equal(scene(page).headWarps.napoleon.length, 2);
    assert.equal(scene(page).warps.length, 2);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

export async function checkDuplicate(page) {
  await click(page, "Duplicate Slice offset");
  const list = page.locator("#stack-napoleon");
  assert.equal(await list.locator("li").count(), 2);
  await list
    .getByRole("button", { name: "Disable Slice offset" })
    .first()
    .click();
  await list
    .getByRole("button", { name: "Move Slice offset up" })
    .last()
    .click();
  assert.equal(scene(page).headWarps.napoleon[1].disabled, true);
  await shot(page, "reordered");
}
