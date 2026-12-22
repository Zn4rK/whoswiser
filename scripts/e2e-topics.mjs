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
  const page = await browser.newPage({ locale: "sv-SE", viewport: { width: 1440, height: 980 } });
  page.setDefaultTimeout(10_000);
  const errors = [], models = [], owls = [], sheets = [], api = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("request", r => {
    const { pathname } = new URL(r.url());
    if (/\/assets\/topics-.*\.bin$/.test(pathname)) models.push(pathname);
    if (/\/assets\/owl-.*\.bin$/.test(pathname)) owls.push(pathname);
    if (/\/assets\/topic-posters-.*\.webp$/.test(pathname)) sheets.push(pathname);
    if (pathname.startsWith("/api/")) api.push(pathname);
  });
  await page.goto(new URL("/?lang=sv", origin).href);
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

  if (shots) await mkdir(shots, { recursive: true });
  const samples = page.locator(".topic-samples");
  const samplePixels = async (label) => {
    await samples.evaluate(node => node.scrollIntoView({ block: "center", behavior: "instant" }));
    return samples.screenshot({ animations: "disabled", path: shots && join(shots, label + ".png") });
  };
  const open = page.getByText("Utforska kategorierna");
  await open.scrollIntoViewIfNeeded();
  await page.evaluate(() => document.fonts.ready);
  const preview = await samples.locator("[data-still]").evaluateAll(async tiles => {
    const sheet = new Image();
    sheet.src = getComputedStyle(tiles[0]).backgroundImage.slice(5, -2);
    await sheet.decode();
    return tiles.map(node => node.dataset.still);
  });
  assert.deepEqual(preview, ["geografi", "musik", "rymden", "sport", "vetenskap"]);
  const closed = await samplePixels("initial");
  if (shots) await page.locator(".topics").screenshot({ path: join(shots, "closed.png") });
  assert.equal(models.length, 0, "Room entry skips the topic download");
  assert.equal(new Set(sheets).size, 1, "The five preview icons share one sheet before opening");

  await open.click();
  const list = page.locator(".topics ul");
  const rows = list.getByRole("button");
  const motion = list.locator("canvas[data-motion]");
  const poses = list.locator("[data-still]");
  const ready = list.locator(".subject-icon[data-ready]").first();
  const count = await rows.count();
  assert.equal(count, 24);
  const atRest = () => poses.evaluateAll(nodes => nodes.map(node => getComputedStyle(node).backgroundPosition));
  const initial = await atRest();
  assert.equal(new Set(initial).size, count);
  await ready.waitFor();
  assert.equal(await motion.count(), 0, "No automatic list gestures");
  assert.ok(closed.equals(await samplePixels("expanded")), "Opening the list must not change any preview pixels");
  assert.deepEqual(await atRest(), initial, "Loading WebGL must leave the posters in place");
  if (shots) await page.locator(".topics").screenshot({ path: join(shots, "open.png"), animations: "disabled" });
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
  await ready.waitFor();
  assert.equal(await motion.count(), 0, "Reopening is silent");
  await first.click();
  assert.ok(await active.evaluate(c => c === window.subjectSurface), "Reopening reuses the same WebGL surface");
  await active.evaluate(c => {
    const ext = c.getContext("webgl").getExtension("WEBGL_lose_context");
    window.restoreTopic = () => ext.restoreContext();
    ext.loseContext();
  });
  await ready.waitFor({ state: "detached" });
  assert.equal(await poses.first().isVisible(), true);
  assert.deepEqual(await atRest(), initial);
  await page.evaluate(() => window.restoreTopic());
  await ready.waitFor();
  await second.click();
  await second.locator("canvas[data-motion]").waitFor();
  assert.equal(models.length, 1, "One archive for the entire visit, including WebGL recovery");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await ready.waitFor({ state: "detached" });
  await first.click();
  assert.equal(await first.getAttribute("aria-expanded"), "true");
  assert.equal(await motion.count(), 0);
  assert.equal(await poses.first().isVisible(), true);
  assert.deepEqual(await atRest(), initial);
  await open.click();
  await page.setViewportSize({ width: 1440, height: 980 });
  assert.ok(closed.equals(await samplePixels("reclosed")), "Reclosing and reduced motion must preserve the preview");
  assert.equal(new Set(sheets).size, 1, "One poster sheet for all states");
  const transfers = await page.evaluate(() => performance.getEntriesByType("resource")
    .filter(r => r.name.includes("/assets/topic-posters-") && r.transferSize > 0));
  assert.equal(transfers.length, 1, "Download the poster image only once");
  assert.deepEqual(api, []);
  assert.deepEqual(errors, []);
  console.log(count, "distinct topics, identical previews, one poster sheet, one topic archive, one owl, no API calls, six widths and reduced motion passed");
} finally {
  await browser.close();
}
