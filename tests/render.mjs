import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const views = [
  ["front", "1"],
  ["three-quarter", "2"],
  ["profile", "4"],
  ["below", "6"],
  ["eyes"],
  ["lips"],
];
const otherViews = [
  ["three-quarter-right", "3"],
  ["profile-right", "5"],
  ["above", "7"],
];

export async function ready(page, resolution) {
  await page
    .locator(`canvas[data-resolution="${resolution}"][data-quality="full"]`)
    .waitFor({ timeout: 90000 });
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        globalThis.requestAnimationFrame(() => resolve()),
      ),
  );
}

// Exercise the production camera controls. Capture only the viewport so
// that the same framing can be compared at the three texture resolutions.
export async function captureHeads(browser, base) {
  const page = await browser.newPage({
    viewport: { width: 1472, height: 952 },
  });
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const downloads = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.endsWith(".sdf")) downloads.push(url.pathname);
  });

  try {
    for (const head of ["napoleon", "womans-head"]) {
      const folder = "shots/render/" + head;
      await mkdir(folder, { recursive: true });
      for (const resolution of [128, 256, 320]) {
        downloads.length = 0;
        const url = new URL(base);
        url.searchParams.set("head", head);
        if (resolution !== 256) url.searchParams.set("res", String(resolution));
        await page.goto(url.href);
        await ready(page, resolution);
        const expected = resolution === 128 ? [128] : [128, resolution];
        assert.equal(downloads.length, expected.length);
        expected.forEach((size, index) => {
          assert.ok(
            downloads[index].startsWith(basePath(base, head, size)),
            downloads[index],
          );
        });
        assert.equal(await page.locator("#head").inputValue(), head);
        assert.ok(await page.locator("#stats").isHidden());
        const canvas = page.locator("canvas");
        const shots = resolution === 256 ? [...views, ...otherViews] : views;
        for (const [view, key] of shots) {
          if (key) {
            if (key !== "1") await page.keyboard.press(key);
          } else
            await page
              .getByRole("button", {
                name: view[0].toUpperCase() + view.slice(1),
                exact: true,
              })
              .click();
          await ready(page, resolution);
          const image = await canvas.screenshot({
            path: `${folder}/${resolution}-${view}.png`,
          });
          assert.ok(
            image.length > 30000,
            `Empty viewport at ${head} ${resolution} ${view}`,
          );
          assert.deepEqual(errors, []);
        }
        console.log(
          "Checked texture order and captured",
          shots.length,
          "views of",
          head,
          resolution,
        );
      }
    }
  } finally {
    await page.close();
  }
}

function basePath(base, head, size) {
  return new URL(`heads/${head}/${size}-`, base).pathname;
}

// Test the URL used for on-device measurement without publishing cloud timings.
export async function checkInteraction(browser, base) {
  const page = await browser.newPage({ viewport: { width: 824, height: 488 } });
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    const canvas = page.locator("canvas");
    let firstPaint;
    await page.route(/\/256-[^/]+\.sdf$/, async (route) => {
      firstPaint = await canvas.getAttribute("data-resolution");
      await route.continue();
    });
    await page.goto(new URL("?stats=1", base).href);
    await ready(page, 256);
    assert.equal(firstPaint, "128");
    const stats = page.locator("#stats");
    await page.waitForFunction(() =>
      document.querySelector("#stats").textContent.includes("fps"),
    );
    assert.match(
      await stats.textContent(),
      /[\d.]+ fps · [\d.]+ ms · 504 × 400/,
    );

    // Observe transitions in the page so slow software rendering can't hide
    // the short-lived low resolution from Playwright's polling loop.
    const transitions = await canvas.evaluateHandle((node) => {
      const sizes = [];
      const observer = new globalThis.MutationObserver(() => {
        const quality = node.dataset.quality;
        if (sizes.length === 0 && quality !== "moving") return;
        if (sizes.at(-1)?.[0] !== quality)
          sizes.push([quality, node.width, node.height]);
        if (quality === "full") observer.disconnect();
      });
      observer.observe(node, {
        attributes: true,
        attributeFilter: ["data-quality"],
      });
      return sizes;
    });
    await page.mouse.move(180, 180);
    await page.mouse.down();
    await page.mouse.move(265, 206, { steps: 4 });
    await page.mouse.up();
    await page.waitForFunction((sizes) => sizes.length === 2, transitions);
    assert.deepEqual(await transitions.jsonValue(), [
      ["moving", 252, 200],
      ["full", 504, 400],
    ]);
    assert.equal(await page.locator('#views [aria-pressed="true"]').count(), 0);
    await page.waitForFunction(() => globalThis.location.hash.length > 1);
    const scene = () =>
      JSON.parse(decodeURIComponent(new URL(page.url()).hash.slice(1)));
    assert.equal(scene().camera.position.length, 3);
    await page.keyboard.press("1");
    assert.equal(await page.locator('#views [aria-pressed="true"]').count(), 1);
    assert.equal(scene().camera, 1);
    assert.deepEqual(errors, []);
    console.log(
      "Verified preview paint, statistics and orbit resolution changes",
    );
  } finally {
    await page.close();
  }
}
