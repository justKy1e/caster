import { checkCalibration } from "./calibration.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";
const server = await createServer({ server: { host: "127.0.0.1", port: 0 } });
await server.listen();
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ["--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const url = server.resolvedUrls.local[0];
  await page.goto(url);
  const panel = page.locator("aside");
  const alert = page.getByRole("alert");
  await page.waitForFunction(
    () => document.querySelector("canvas").width === 1600,
  );
  assert.equal(await alert.isVisible(), false);
  assert.equal((await panel.boundingBox()).width, 320);
  await page.screenshot({ path: "shots/shell.png" });
  console.log(
    "Dev first contentful paint (ms)",
    await page.evaluate(
      () =>
        performance.getEntriesByName("first-contentful-paint")[0]?.startTime,
    ),
  );
  await page.getByRole("button", { name: "Hide panel" }).click();
  await page.waitForFunction(
    () => document.querySelector("canvas").width === 1920,
  );
  assert.equal(await panel.isVisible(), false);
  await page.screenshot({ path: "shots/viewport.png" });
  await page.keyboard.press("h");
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForFunction(
    () => document.querySelector("canvas").width === 704,
  );
  await page.screenshot({ path: "shots/landscape.png" });
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.reload();
  await alert.waitFor();
  await page.screenshot({ path: "shots/unsupported.png" });
  assert.deepEqual(errors, []);
  await checkCalibration(browser, url);
} finally {
  await browser?.close();
  await server.close();
}
