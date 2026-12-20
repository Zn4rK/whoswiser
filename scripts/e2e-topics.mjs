// Run against the built site with node scripts/e2e-topics.mjs [origin] [screenshots].
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const origin = process.argv[2] || "http://127.0.0.1:8787";
const shots = process.argv[3];
const browser = await chromium.launch({
  ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" }),
  args: ["--enable-unsafe-swiftshader"],
});

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 980 } });
  page.setDefaultTimeout(10_000);
  const errors = [], models = [], owls = [], api = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("request", r => {
    const { pathname } = new URL(r.url());
    if (/\/assets\/topics-.*\.bin$/.test(pathname)) models.push(pathname);
    if (/\/assets\/owl-.*\.bin$/.test(pathname)) owls.push(pathname);
    if (pathname.startsWith("/api/")) api.push(pathname);
  });
  await page.goto(origin);
  // The hero shares its shaders with the topic list. The sofa, gloves and
  // trophy have independent buffers and must not count as owl downloads.
  const owl = page.locator(".owl.playing").first();
  const turn = page.getByRole("button", { name: "Snurra på ugglan" });
  await owl.waitFor();
  const front = await owl.locator("canvas").evaluate(canvas => canvas.toDataURL());
  await turn.click();
  await page.waitForFunction(previous => {
    const canvas = document.querySelector(".owl.playing canvas");
    return canvas && canvas.toDataURL() !== previous;
  }, front);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await turn.waitFor({ state: "detached" });
  const poster = page.locator(".owl img").first();
  await poster.waitFor();
  await poster.evaluate(img => img.decode());
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await owl.waitFor();
  assert.equal(owls.length, 1, "The same owl mesh survives a motion preference change");

  const open = page.getByText("Utforska kategorierna");
  await open.scrollIntoViewIfNeeded();
  await page.evaluate(() => document.fonts.ready);
  assert.equal(models.length, 0, "Room entry skips the topic download");

  await open.click();
  const list = page.locator(".topics ul");
  const rows = list.getByRole("button");
  const motion = list.locator("canvas[data-motion]");
  const poses = list.locator("canvas[data-still]");
  const count = await rows.count();
  assert.equal(count, 24);
  await page.waitForFunction(count =>
    document.querySelectorAll(".topics ul canvas[data-still]").length === count, count);
  assert.equal(await motion.count(), 0, "No automatic list gestures");
  const atRest = () => poses.evaluateAll(nodes => nodes.map(node => node.toDataURL()));
  const initial = await atRest();
  assert.equal(new Set(initial).size, count);
  const first = rows.first(), second = rows.nth(1);
  const heights = () => rows.evaluateAll(items => items.map(e => e.clientHeight));
  const targets = await heights();
  await first.click();
  const active = first.locator("canvas[data-motion]");
  const start = await active.evaluate(c => {
    window.subjectSurface = c;
    return c.toDataURL();
  });
  await page.waitForFunction(previous => {
    const node = document.querySelector(".topics ul canvas[data-motion]");
    return node && node.toDataURL() !== previous;
  }, start);
  await second.click();
  await second.locator("canvas[data-motion]").waitFor();
  assert.equal(await motion.count(), 1);
  assert.equal(await active.count(), 0);
  assert.equal(await second.getAttribute("aria-expanded"), "true");
  assert.match(await page.locator(".topics [role=status]").innerText(), /Flaggor och valutor/);
  await motion.waitFor({ state: "detached" });
  assert.deepEqual(await heights(), targets, "Tap targets must stay in place");
  await second.press("Enter");
  await second.locator("canvas[data-motion]").waitFor();
  assert.equal(await second.getAttribute("aria-expanded"), "false");
  await motion.waitFor({ state: "detached" });
  assert.deepEqual(await atRest(), initial, "All topics returned to their own rest poses");

  if (shots) await mkdir(shots, { recursive: true });
  for (const width of [1440, 1024, 821, 768, 390, 320]) {
    await page.setViewportSize({ width, height: width < 800 ? 800 : 980 });
    await list.evaluate(node => node.scrollIntoView({ block: "start" }));
    const clipped = await rows.evaluateAll(nodes => nodes.filter(button =>
      button.scrollWidth > button.clientWidth + 1 || button.getBoundingClientRect().right > innerWidth
    ).map(b => b.textContent));
    assert.deepEqual(clipped, [], "Overflow at " + width);
    assert.equal(await motion.count(), 0);
    if (shots && [1440,390,320].includes(width)) {
      await page.screenshot({path:join(shots, "subjects-" + width + ".png")});
    }
  }

  await open.click();
  await open.click();
  await poses.first().waitFor();
  assert.equal(await motion.count(), 0, "Reopening is silent");
  await first.click();
  assert.ok(await active.evaluate(c => c === window.subjectSurface), "Reopening reuses the same WebGL surface");
  await active.evaluate(c => {
    const ext = c.getContext("webgl").getExtension("WEBGL_lose_context");
    window.restoreTopic = () => ext.restoreContext();
    ext.loseContext();
  });
  await poses.first().waitFor({ state: "detached" });
  assert.equal(await first.locator("img").isVisible(), true);
  await page.evaluate(() => window.restoreTopic());
  await page.waitForFunction(count =>
    document.querySelectorAll(".topics ul canvas[data-still]").length === count, count);
  await second.click();
  await second.locator("canvas[data-motion]").waitFor();
  assert.equal(models.length, 1, "One archive for the entire visit, including WebGL recovery");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await poses.first().waitFor({ state: "detached" });
  await first.click();
  assert.equal(await first.getAttribute("aria-expanded"), "true");
  assert.equal(await motion.count(), 0);
  assert.equal(await first.locator("img").isVisible(), true);
  assert.deepEqual(api, []);
  assert.deepEqual(errors, []);
  console.log(count, "distinct topics, one topic archive, one owl, no API calls, six widths and reduced motion passed");
} finally {
  await browser.close();
}
