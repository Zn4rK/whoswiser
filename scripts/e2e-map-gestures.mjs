// Run against the built site with node scripts/e2e-map-gestures.mjs [port].
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const baseURL = "http://localhost:" + Number(process.argv[2] ?? "8787");
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" });
try {
  const phone = await browser.newPage({
    baseURL, viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  });
  phone.setDefaultTimeout(8_000);
  const errors = [], tiles = new Set();
  phone.on("pageerror", error => errors.push(error.message));

  // An empty protobuf is a valid vector tile without any layers.
  const planet = "https://tiles.openfreemap.org/planet";
  const headers = { "Access-Control-Allow-Origin": "*" };
  await phone.route("https://tiles.openfreemap.org/**", route => {
    const url = route.request().url();
    if (url === planet) return route.fulfill({ headers, json: { tiles: [planet + "/test/{z}/{x}/{y}.pbf"] } });
    tiles.add(url);
    return route.fulfill({ headers, contentType: "application/x-protobuf", body: Buffer.alloc(0) });
  });
  await phone.goto("/map?lang=sv");
  await phone.waitForFunction(() => typeof window.setQuizMap === "function");
  await phone.evaluate(() => {
    const settings = { region: "se", interactive: true };
    window.answers = [];
    window.QuizMap = {
      postMessage(json) {
        const pin = JSON.parse(json);
        window.answers.push(pin);
        window.setQuizMap({ ...settings, pin });
      },
    };
    window.setQuizMap(settings);
  });

  const zoom = phone.locator(".leaflet-control-zoom-in");
  await zoom.waitFor();
  for (let i = 0; i < 12 && await zoom.getAttribute("aria-disabled") !== "true"; i++) {
    const transition = phone.locator(".leaflet-zoom-anim");
    await Promise.all([transition.waitFor({ state: "attached" }), zoom.tap()]);
    await transition.waitFor({ state: "detached" });
  }
  assert.equal(await zoom.getAttribute("aria-disabled"), "true", "Zoom stops at the limit");
  await phone.waitForFunction(() => document.querySelector(".leaflet-tile-loaded") &&
    !document.querySelector(".leaflet-tile:not(.leaflet-tile-loaded)"));
  const level = planet + "/test/12/";
  assert.ok([...tiles].some(url => url.startsWith(level)), "The zoom control reaches level 12");

  const map = phone.locator(".leaflet-container");
  const marker = phone.locator(".quiz-pin");
  await map.tap({ position: { x: 160, y: 680 } });
  await marker.waitFor();
  const original = await marker.elementHandle();
  const before = await phone.evaluate(() => window.answers);
  assert.equal(before.length, 1, "One tap places one pin");

  // Hold a real touch drag open while the next rows load. Requests made on release are too late.
  const session = await phone.context().newCDPSession(phone);
  const touch = (type, y) => session.send("Input.dispatchTouchEvent", {
    type, touchPoints: y === undefined ? [] : [{ x: 235, y }],
  });
  const loaded = new Set(tiles);
  await touch("touchStart", 690);
  await Promise.all([
    phone.waitForRequest(request => request.url().startsWith(level) && !loaded.has(request.url())),
    (async () => {
      for (let y = 660; y >= 90; y -= 30) await touch("touchMove", y);
    })(),
  ]);
  assert.ok(await phone.locator("body.leaflet-dragging").count(), "Tiles requested during the pan");
  await phone.locator(".quiz-map-previews canvas.leaflet-tile-loaded").first().waitFor({ state: "attached" });
  await phone.waitForTimeout(100); // Hold still beyond Leaflet’s 50 ms inertia window.
  await touch("touchEnd");
  await phone.locator("body.leaflet-dragging").waitFor({ state: "detached" });
  assert.ok(await marker.evaluate((node, first) => node === first, original), "Panning preserves the marker element");
  assert.ok((await marker.boundingBox()).y < 110, "The pin moved with the map");
  assert.deepEqual(await phone.evaluate(() => window.answers), before, "A pan never sends an answer");

  await map.tap({ position: { x: 290, y: 390 } });
  await phone.waitForFunction(() => window.answers.length > 1);
  const answers = await phone.evaluate(() => window.answers);
  assert.equal(answers.length, 2, "A second tap adjusts the pin once");
  assert.notDeepEqual(answers[1], answers[0]);
  await phone.waitForFunction(() => {
    const box = document.querySelector(".quiz-pin")?.getBoundingClientRect();
    return box && Math.abs(box.x + box.width / 2 - 290) < 2 && Math.abs(box.y + box.height / 2 - 390) < 2;
  });
  assert.equal(await marker.count(), 1);
  assert.deepEqual(errors, []);
  console.log("Mobile map zoom, in-drag tile loading, stable pin and tap adjustment passed");
} finally {
  await browser.close();
}
