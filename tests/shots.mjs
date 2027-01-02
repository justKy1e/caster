import { checkPull, checkPanels, checkTablet } from "./interface.mjs";
import { captureStacks } from "./stacks.mjs";
import { captureDistortions } from "./distortion.mjs";
import { checkCalibration } from "./calibration.mjs";
import { captureHeads, checkInteraction, ready } from "./render.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { build, preview } from "vite";

await build();
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ["--enable-unsafe-swiftshader"],
  });
  const url = server.resolvedUrls.local[0];
  await captureStacks(browser, url);
  await captureDistortions(browser, url);
  await captureHeads(browser, url);
  await checkInteraction(browser, url);

  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
  });
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url);
  const panel = page.locator("aside");
  const alert = page.getByRole("alert");
  await ready(page, 256);
  const waitForWidth = (width) =>
    page.waitForFunction(
      (expected) => document.querySelector("canvas").width === expected,
      width,
    );
  await waitForWidth(1600);
  assert.equal(await alert.isVisible(), false);
  assert.equal((await panel.boundingBox()).width, 320);
  await page.screenshot({ path: "shots/shell.png" });
  await page.getByRole("button", { name: "Hide panel" }).click();
  await waitForWidth(1920);
  assert.equal(await panel.isVisible(), false);
  await page.screenshot({ path: "shots/viewport.png" });
  await page.keyboard.press("h");
  await page.setViewportSize({ width: 1024, height: 768 });
  await waitForWidth(704);
  await page.screenshot({ path: "shots/landscape.png" });
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.reload();
  await alert.waitFor();
  await page.screenshot({ path: "shots/unsupported.png" });
  assert.deepEqual(errors, []);
  await page.close();
  await checkCalibration(browser, url);
  await checkPull(browser, url);
  await checkPanels(browser, url);
  await checkTablet(browser, url);
} finally {
  await browser?.close();
  await server.close();
}
