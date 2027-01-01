import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Use a fixed viewport for picking. These clicks test the UI only and
// never write landmark files to the repository.
const scans = [
  {
    file: "Womans_Head.stl",
    shot: "shots/calibrate-womans-head.png",
    clicks: [
      [561, 318],
      [454, 315],
      [498, 379],
      [498, 442],
      [498, 496],
    ],
  },
  {
    file: "NAPOLEON_fix.OBJ",
    shot: "shots/calibrate-napoleon.png",
    clicks: [
      [530, 274],
      [450, 274],
      [491, 320],
      [490, 354],
      [490, 392],
    ],
  },
];

async function checkPicking(page, { file, clicks }) {
  const count = page.locator("#count");
  const save = page.getByRole("button", { name: "Download JSON" });
  const undo = page.getByRole("button", { name: "Undo last point" });
  assert.equal(await count.textContent(), "0 / 5");
  assert.ok(await undo.isDisabled());
  await page.mouse.click(25, 95);
  assert.match(await page.locator("#status").innerText(), /missed/);

  await page.mouse.move(480, 310);
  await page.mouse.down();
  await page.mouse.move(560, 330, { steps: 3 });
  await page.mouse.up();
  assert.equal(await count.textContent(), "0 / 5");
  await page.getByRole("button", { name: "Frame scan" }).click();

  for (const [x, y] of clicks) {
    assert.ok(await save.isDisabled());
    await page.mouse.click(x, y);
  }
  assert.equal(await count.textContent(), "5 / 5");
  await undo.click();
  assert.equal(await count.textContent(), "4 / 5");
  assert.ok(await save.isDisabled());
  assert.equal(
    await page.locator('li[aria-current="step"]').textContent(),
    "Chin",
  );
  await page.mouse.click(...clicks.at(-1));
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    save.click(),
  ]);
  assert.equal(download.suggestedFilename(), file.replace(/\.[^.]+$/, ".json"));
  const points = JSON.parse(await readFile(await download.path(), "utf8"));
  assert.deepEqual(Object.keys(points), [
    "leftEye",
    "rightEye",
    "noseTip",
    "mouthCenter",
    "chin",
  ]);
  for (const xyz of Object.values(points)) {
    assert.equal(xyz.length, 3);
    assert.ok(xyz.every(Number.isFinite));
  }
  await download.delete();
}

export async function checkCalibration(browser, url) {
  const page = await browser.newPage({
    viewport: { width: 1300, height: 880 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const folder = await mkdtemp(join(tmpdir(), "caster-scans-"));
  try {
    await page.goto(new URL("calibrate.html", url).href);
    await page.locator("li").first().waitFor();
    await page.screenshot({ path: "shots/calibrate.png" });
    for (const scan of scans) {
      execFileSync("unzip", [
        "-q",
        "scans/" + scan.file + ".zip",
        scan.file,
        "-d",
        folder,
      ]);
      const [picker] = await Promise.all([
        page.waitForEvent("filechooser"),
        page.getByRole("button", { name: /Choose scan|Change scan/ }).click(),
      ]);
      await picker.setFiles(join(folder, scan.file), { timeout: 90000 });
      await page
        .getByText(scan.file, { exact: true })
        .waitFor({ timeout: 90000 });
      await page.screenshot({ path: scan.shot });
      await checkPicking(page, scan);
      console.log("Checked calibration and JSON for", scan.file);
    }
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
    await rm(folder, { recursive: true, force: true });
  }
}
