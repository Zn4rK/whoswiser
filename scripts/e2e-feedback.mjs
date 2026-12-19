/**
 * Run against a test Worker with the built client. Creates one guest and starts
 * a mixed set and a duel. Prints timings from the browser, including network time.
 */
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const base = process.argv[2] ?? "http://127.0.0.1:8787";
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(10_000);
  await page.addInitScript(() => {
    const times = window.times = {};
    document.addEventListener("click", (e) => {
      if (e.target.closest(".category-card,.pool-mixed,.after .btn")) {
        times.start = performance.now();
        times.enabled = times.tap = times.verdict = null;
      }
      if (e.target.closest(".answer")) times.tap = performance.now();
    }, true);
    new MutationObserver(() => {
      if (times.start && !times.enabled && document.querySelector(".answer:enabled")) times.enabled = performance.now();
      if (times.tap && !times.verdict && document.querySelector(".stamp")) times.verdict = performance.now();
    }).observe(document, { subtree: true, childList: true, attributeFilter: ["disabled"] });
  });
  await page.goto(base);
  await page.locator("#name").fill("Testspelare");
  await page.getByText("Börja spela").click();
  const results = [];
  for (const mode of ["pool", "duel"]) {
    if (mode === "pool") {
      await page.locator(".tile--pool").click();
      await page.locator(".pool-mixed").click();
    } else {
      await page.goto(new URL("/", base).href);
      await page.locator(".tile--sun").click();
      await page.getByText("Klar", { exact: true }).click();
      await page.getByText("Välj kategori").click();
      await page.locator(".category-card").first().click();
    }
    for (let i = 0; i < 2; i++) {
      if (i) await page.locator(".after .btn").click();
      await page.locator(".answer:enabled").first().waitFor();
      const request = page.waitForResponse((response) => response.url().endsWith("/answer"));
      await page.locator(".answer").nth(i).tap();
      const res = await request;
      assert.match(res.headers()["content-type"], /application\/x-ndjson/);
      await page.locator(".stamp").waitFor();
      const timing = await page.evaluate(() => window.times);
      assert.ok(timing.verdict && timing.enabled);
      const lines = (await res.text()).trim().split("\n").map((line) => JSON.parse(line));
      assert.equal(lines.length, 2);
      assert.equal(lines[0].stats, null);
      assert.ok(lines[1].stats);
      assert.equal(await page.locator(".stamp b").innerText(), lines[0].correct ? "Rätt!" : "Fel");
      await page.locator(".stat").waitFor();
      results.push({ mode, question: i + 1, toButtonsMs: Math.round(timing.enabled - timing.start),
        toVerdictMs: Math.round(timing.verdict - timing.tap) });
    }
  }
  console.table(results);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
