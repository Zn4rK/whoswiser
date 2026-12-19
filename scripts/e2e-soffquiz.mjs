/**
 * Start the built web app with npm run dev:worker, then run
 * node scripts/e2e-soffquiz.mjs [http://127.0.0.1:8787]
 * CHROME selects an executable, SOFFQUIZ_SCREENSHOTS an optional PNG directory.
 * SOFFQUIZ_IDLE_MS adds quiet lobby time before play, e.g. 15000 for hibernation.
 * Traffic is measured on the client. Static assets and the Cast SDK are excluded.
 */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "playwright-core";
import { PNG } from "pngjs";
import decode from "jsqr";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:8787").origin;
const output = process.env.SOFFQUIZ_SCREENSHOTS;
const idle = Number(process.env.SOFFQUIZ_IDLE_MS ?? 0);
const failures = [];
const traffic = {};
const http = [];
const sockets = [];

function observe(page, role) {
  const meter = traffic[role] = { GET: 0, POST: 0, WS: 0, sent: 0, received: 0 };
  page.setDefaultTimeout(10_000);
  page.on("pageerror", (e) => failures.push(role + ": " + e.message));
  page.on("request", (req) => {
    const { pathname } = new URL(req.url());
    if (!pathname.startsWith("/api/") || req.resourceType() === "websocket") return;
    meter[req.method()] = (meter[req.method()] ?? 0) + 1;
    http.push(role + " " + req.method() + " " + pathname);
  });
  page.on("websocket", (ws) => {
    const { pathname } = new URL(ws.url());
    if (!pathname.startsWith("/api/rooms/")) return;
    meter.WS++;
    sockets.push(pathname);
    ws.on("framesent", () => meter.sent++);
    ws.on("framereceived", () => meter.received++);
    ws.on("socketerror", () => failures.push(role + ": socket error"));
  });
}

async function shot(page, name) {
  if (output) await page.screenshot({ path: join(output, name + ".png") });
}

async function checkTV(page) {
  const { dw, dh } = await page.locator("#app").evaluate((root) => ({
    dw: root.scrollWidth - root.clientWidth, dh: root.scrollHeight - root.clientHeight,
  }));
  assert.ok(dw <= 1 && dh <= 1, `TV must fit on screen, overflow ${dw} × ${dh}`);
}

async function stressTV(page) {
  // Force a large layout without mutating any game state. The next phase re-renders it.
  await page.evaluate(() => {
    const root = document.querySelector(".sofa-stage");
    root.querySelector("h1").textContent = "Vilken av följande svenska kompositörer skrev musiken till den omtalade föreställningen på Kungliga Operan i Stockholm år 1901?";
    for (const option of root.querySelectorAll(".sofa-option > span")) {
      option.firstChild.textContent = "Ett ovanligt långt svarsalternativ i två eller tre rader";
      const picks = document.createElement("span");
      picks.className = "sofa-picks";
      picks.textContent = "Alexandra · Margareta · Sebastian · Viktoria";
      option.replaceChildren(option.firstChild, picks);
    }
    window.dispatchEvent(new Event("resize"));
  });
  await checkTV(page);
  await shot(page, "long-reveal");
}

async function cast(receiver, code, sender) {
  // Exercise the real receiver page and message listener without a physical Chromecast.
  await receiver.addInitScript(() => {
    window.effects = 0;
    window.locks = 0;
    window.socketClosed = false;
    window.WebSocket = class extends WebSocket {
      constructor(...args) {
        super(...args);
        this.addEventListener("close", () => { window.socketClosed = true; });
      }
    };
    Object.defineProperty(navigator, "wakeLock", { value: { request: async (kind) => {
      if (kind !== "screen") throw new Error("Unexpected lock type");
      window.locks++;
      return { release: async () => { window.locks--; } };
    } } });
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) { window.effects++; return start.apply(this, args); };
  });
  await receiver.route("https://www.gstatic.com/**", (route) => route.fulfill({
    contentType: "application/javascript",
    body: `window.events = {};
    window.senders = [{ id: "phone" }];
    window.stops = 0;
    window.cast = { framework: {
      system: {
        EventType: { SENDER_CONNECTED: "join", SENDER_DISCONNECTED: "leave", SHUTDOWN: "shutdown" },
        DisconnectReason: { REQUESTED_BY_SENDER: "user" }
      },
      CastReceiverContext: { getInstance: () => ({
      addEventListener: (type, handler) => { window.events[type] = handler; },
      getSenders: () => window.senders,
      stop: () => { window.stops++; window.events.shutdown(); },
      addCustomMessageListener: (channel, handler) => { window.onRoom = { channel, handler }; },
      start: () => { window.ready = true; }
    }) } } };`,
  }));
  await receiver.goto("/tv?cast=1");
  await receiver.waitForFunction(() => window.ready && window.onRoom);
  assert.equal(await receiver.evaluate(() => window.onRoom.channel), "urn:x-cast:se.klokduell.room");
  if (sender) {
    await sender.getByRole("button", { name: "Casta till tv" }).click();
    const sent = await sender.evaluate(() => window.sentRoom);
    assert.deepEqual(sent, { channel: "urn:x-cast:se.klokduell.room", data: { code }, appId: "DF92C4B2" });
    await receiver.evaluate((message) => window.onRoom.handler(message), { data: sent.data });
  } else {
    await receiver.evaluate((code) => window.onRoom.handler({ data: { code } }), code);
  }
  assert.equal(await receiver.locator(".sofa-invite strong").innerText(), code);
  await receiver.getByText("Skanna för att spela och rösta").waitFor();
  assert.equal(await receiver.evaluate(() => window.locks), 1);
  await receiver.evaluate(() => {
    window.events.leave({ senderId: "other", reason: "user" });
    window.senders = [];
    window.events.leave({ senderId: "phone", reason: "transport_closed" });
    window.senders = [{ id: "phone" }];
    window.events.join({ senderId: "phone" });
  });
  assert.equal(await receiver.evaluate(() => window.stops), 0, "Allow other senders and brief network drops");
}

async function stopCast(receiver, code, sender) {
  if (sender) {
    await sender.getByRole("button", { name: "Stoppa cast" }).click();
    assert.equal(await sender.evaluate(() => window.stopReceiver), true);
    await sender.getByRole("button", { name: "Casta till tv" }).waitFor();
  }
  await receiver.evaluate((code) => {
    window.senders = [];
    window.events.leave({ senderId: "phone", reason: "user" });
    window.events.shutdown();
    window.onRoom.handler({ data: { code } });
  }, code);
  await receiver.waitForFunction(() => window.socketClosed);
  assert.equal(await receiver.evaluate(() => window.stops), 1, "Request receiver stop exactly once");
  assert.equal(await receiver.evaluate(() => window.locks), 0, "Release the TV wake lock immediately");
  assert.equal(await receiver.locator("#app").innerText(), "", "Late messages must not restart the receiver");
}

// Exercise the timeout without waiting 30 real seconds or opening another room.
async function checkDisconnectTimeout(receiver) {
  await receiver.clock.install();
  await receiver.reload();
  await receiver.waitForFunction(() => window.ready);
  const drop = () => receiver.evaluate(() => {
    window.senders = [];
    window.events.leave({ senderId: "phone", reason: "transport_closed" });
  });
  await drop();
  await receiver.clock.fastForward(20_000);
  assert.equal(await receiver.evaluate(() => window.stops), 0);
  await receiver.evaluate(() => {
    window.senders = [{ id: "phone" }];
    window.events.join({ senderId: "phone" });
  });
  await receiver.clock.fastForward(15_000);
  assert.equal(await receiver.evaluate(() => window.stops), 0, "A reconnected sender keeps the TV active");
  await drop();
  await receiver.clock.fastForward(31_000);
  assert.equal(await receiver.evaluate(() => window.stops), 1, "An abandoned receiver must shut down");
}

async function play(browser) {
  const screen = async (role, width, height) => {
    const context = await browser.newContext({
      baseURL: base, viewport: { width, height }, reducedMotion: "reduce", hasTouch: width < 500,
    });
    const page = await context.newPage();
    observe(page, role);
    return page;
  };
  const all = await Promise.all([
    screen("Host", 430, 900), screen("TV", 1280, 720), screen("Cast", 1080, 640),
    screen("Mira", 390, 844), screen("Otto", 360, 740),
  ]);
  const [host, tv, receiver, mira, otto] = all;
  const hosted = base === "https://klokduell.eagerpatch.workers.dev";
  if (hosted) {
    // Let the real web sender select the application and send a room to a fake Cast device.
    await host.route("https://www.gstatic.com/cv/js/sender/**", (route) => route.fulfill({
      contentType: "application/javascript",
      body: `let session, appId, changed;
        const sender = {
          setOptions(options) { appId = options.receiverApplicationId; },
          addEventListener(type, handler) { if (type === "session") changed = handler; },
          endCurrentSession(stop) {
            window.stopReceiver = stop;
            session = null;
            changed();
          },
          getCurrentSession() { return session; },
          async requestSession() {
            session = { async sendMessage(channel, data) { window.sentRoom = { appId, channel, data }; } };
            changed();
          }
        };
        window.cast = { framework: {
          CastContextEventType: { SESSION_STATE_CHANGED: "session" }, CastContext: { getInstance: () => sender }
        } };
        window.__onGCastApiAvailable(true);`,
    }));
  }
  const displays = [tv, receiver];
  const guests = [[mira, "Mira"], [otto, "Otto"]];
  const scores = { Alex: 0, Mira: 0, Otto: 0 };
  const waitForAll = (selector) => Promise.all(all.map((page) => page.locator(selector).waitFor()));

  // Use browser fetch so the host signup is included in the HTTP counters.
  await host.goto("/host");
  await host.evaluate(async () => {
    const response = await fetch("/api/users", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Värd" }),
    });
    if (!response.ok) throw new Error("Signup failed " + response.status);
    localStorage.setItem("klokduell:token", (await response.json()).token);
  });
  await host.reload();
  await host.getByText("Skapa rum").click();
  const code = await host.locator(".sofa-invite strong").innerText();
  assert.match(code, /^[A-HJKMNP-Z2-9]{6}$/);
  await tv.goto("/tv?room=" + code);
  await tv.locator(".sofa-invite img").waitFor();
  const png = PNG.sync.read(await tv.screenshot());
  const link = decode(new Uint8ClampedArray(png.data), png.width, png.height)?.data;
  assert.equal(link, base + "/play?room=" + code, "TV QR must point to the guest URL");
  await cast(receiver, code, hosted ? host : null);
  await host.getByText("Byt namn").click();
  await host.getByLabel("Ditt namn i rummet").fill("Alex");
  await host.getByText("Spara namn").click();
  await tv.locator(".sofa-guests").getByText("Alex").waitFor();

  for (const [page, name] of guests) {
    await page.goto(link);
    await page.getByLabel("Vad heter du?").fill(name);
    if (page === mira) await shot(page, "join");
    await page.getByText("Hoppa in").click();
    await page.getByText("Välkommen, " + name + "!").waitFor();
  }
  await Promise.all([host, ...displays].map((page) => page.getByText("3 i soffan").waitFor()));
  const vote = async (page, category, count) => {
    await page.getByRole("button", { name: "Rösta på quizet" }).click();
    await page.getByRole("button", { name: category, exact: true }).click();
    await page.getByLabel("Eget antal frågor").fill(String(count));
    if (page === mira) await shot(page, "vote");
    await page.getByText("Spara min röst").click();
    await page.getByText("Ändra min röst").waitFor();
  };
  const total = 7;
  await vote(host, "Musik", total);
  await vote(mira, "Blandat", 5);
  await vote(otto, "Musik", total);
  await tv.getByText("7 frågor · 3 har röstat").waitFor();
  assert.equal(await tv.locator(".sofa-poll strong").innerText(), "Musik");
  await shot(mira, "voted");
  await shot(host, "host");
  await shot(tv, "tv");
  await checkTV(tv);
  if (hosted) {
    for (const display of displays) {
      assert.ok(await display.locator(".sofa-invite p b").evaluate((el) =>
        el.clientHeight <= parseFloat(getComputedStyle(el).lineHeight) + 1), "Guest URL should fit on one TV line");
    }
  }
  const setupRequests = http.length;
  if (idle) {
    const sent = () => Object.values(traffic).reduce((sum, role) => sum + role.sent, 0);
    const before = sent();
    await sleep(idle);
    console.log(`Lobby idle for ${idle}ms. API requests: ${http.length - setupRequests}, WS sent: ${sent() - before}.`);
    assert.equal(http.length, setupRequests, "An idle lobby should make no HTTP requests");
    assert.equal(sent(), before, "An idle lobby should send no WebSocket messages");
  }
  const started = Date.now();
  await host.getByText("Starta quizet").click();
  for (let index = 0; index < total; index++) {
    await waitForAll('.sofa-stage[data-phase="question"]');
    const questions = await Promise.all(all.map((page) => page.locator(".sofa-stage h1").innerText()));
    assert.equal(new Set(questions).size, 1, "All five screens must show the same question");
    assert.equal(await tv.locator(".sofa-stage header strong").innerText(), "Musik");
    if (index === 0) {
      await shot(mira, "phone");
      await shot(tv, "tv-question");
      await checkTV(tv);
    }
    const pick = index % 4;
    await mira.locator(".sofa-option").nth(pick).tap();
    await mira.locator(".sofa-option.chosen").waitFor();
    const privateOutcome = await mira.locator(".sofa-status").innerText();
    assert.ok(["Rätt! +1 poäng", "Fel svar"].includes(privateOutcome));
    await mira.locator(".sofa-fact").waitFor();
    await Promise.all(displays.map((page) => page.getByText("1 av 3 har svarat").waitFor()));
    for (const page of [...displays, host, otto]) {
      assert.equal(await page.locator(".sofa-option.right, .sofa-option.wrong").count(), 0, "Other screens cannot see Mira's verdict");
      assert.equal(await page.locator(".sofa-fact, .sofa-picks").count(), 0);
    }
    if (index === 0) {
      await mira.reload();
      await mira.locator(".sofa-option.chosen").waitFor();
      assert.equal(await mira.locator(".sofa-option:enabled").count(), 0, "Reload must keep answers locked");
      assert.ok(await mira.locator(".sofa-option").nth(pick).evaluate((el) => el.classList.contains("chosen")));
      assert.equal(await mira.locator(".sofa-status").innerText(), privateOutcome);
    }
    const hostPick = (pick + 2) % 4;
    await host.locator(".sofa-option").nth(hostPick).tap();
    await host.locator(".sofa-fact").waitFor();
    await tv.getByText("2 av 3 har svarat").waitFor();
    assert.equal(await tv.locator(".sofa-fact, .sofa-picks").count(), 0);
    await otto.locator(".sofa-option").nth((pick + 1) % 4).tap();
    await waitForAll('.sofa-stage[data-phase="reveal"]');
    const correct = await Promise.all(all.map((page) => page.locator(".sofa-option").evaluateAll(
      (options) => options.findIndex((option) => option.classList.contains("right")),
    )));
    assert.ok(correct[0] >= 0 && correct.every((i) => i === correct[0]), "Inconsistent reveal");
    assert.equal(privateOutcome, pick === correct[0] ? "Rätt! +1 poäng" : "Fel svar");
    scores.Mira += Number(pick === correct[0]);
    scores.Otto += Number((pick + 1) % 4 === correct[0]);
    scores.Alex += Number(hostPick === correct[0]);
    for (const page of all) {
      assert.match(await page.locator(".sofa-option").nth(hostPick).locator(".sofa-picks").innerText(), /Alex/);
      assert.match(await page.locator(".sofa-option").nth(pick).locator(".sofa-picks").innerText(), /Mira/);
      assert.equal(await page.getByText("Facit", { exact: true }).count(), 0);
    }
    if (index === 0) {
      await shot(tv, "reveal");
      await shot(mira, "phone-reveal");
      assert.ok(await receiver.evaluate(() => window.effects > 0));
      await checkTV(tv);
      await stressTV(receiver);
    }
    await host.getByText(index === total - 1 ? "Visa resultat" : "Nästa fråga").click();
  }
  await waitForAll(".sofa-board");
  assert.equal(await receiver.evaluate(() => window.locks), 0);
  for (const page of all) {
    const result = await page.locator(".sofa-board li").evaluateAll((rows) =>
      Object.fromEntries(rows.map((row) => [row.querySelector("span").innerText, parseInt(row.querySelector("strong").innerText, 10)])),
    );
    assert.deepEqual(result, scores, "Final scores must reflect all reveals");
  }
  await shot(tv, "results");
  await shot(otto, "result-phone");
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`${total} questions in ${seconds}s. API requests after lobby: ${http.length - setupRequests}.`);
  assert.equal(http.length, setupRequests);
  const beforeMute = await receiver.evaluate((code) => {
    window.onRoom.handler({ data: { code, sound: false } });
    return window.effects;
  }, code);
  await host.getByText("Spela igen").click();
  for (const [page, name] of guests) await page.getByText("Välkommen, " + name + "!").waitFor();
  for (const page of [host, tv, receiver]) {
    assert.equal(await page.locator(".sofa-invite strong").innerText(), code);
    assert.equal(await page.locator(".sofa-guests span").count(), 3);
    await page.getByText("10 frågor · 0 har röstat").waitFor();
  }
  assert.equal(await receiver.evaluate(() => window.locks), 1);
  await vote(otto, "Blandat", 1);
  await tv.getByText("1 fråga · 1 har röstat").waitFor();
  await host.getByText("Starta quizet").click();
  await waitForAll('.sofa-stage[data-phase="question"]');
  assert.equal(await receiver.evaluate(() => window.effects), beforeMute, "Muted Cast should stay quiet");
  await stopCast(receiver, code, hosted ? host : null);
  all.splice(all.indexOf(receiver), 1);
  for (const page of [host, mira, otto]) await page.locator(".sofa-option").first().tap();
  await waitForAll('.sofa-stage[data-phase="reveal"]');
  await host.getByText("Visa resultat").click();
  await waitForAll(".sofa-board");
  assert.equal(await receiver.evaluate(() => window.locks), 0);
  console.log("Cast stopped during the rematch. The host and guests finished the same game.");
  assert.ok((await tv.locator(".sofa-board").innerText()).includes("Alex"));
  await checkDisconnectTimeout(receiver);
  assert.deepEqual(failures, []);
  assert.deepEqual(http, ["Host POST /api/users", "Host POST /api/rooms",
    "Host POST /api/rooms/" + code + "/participation", "Host POST /api/rooms/" + code + "/rematch"],
    "Unexpected room polling or HTTP move");
  assert.ok(sockets.every((path) => path === "/api/rooms/" + code + "/ws"));
  for (const [role, meter] of Object.entries(traffic)) {
    assert.equal(meter.WS, role === "Mira" ? 2 : 1, role + " unexpected room connection count");
    assert.ok(meter.received >= total * 2 + 2, role + " missing live updates");
  }
}

if (output) await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" }),
  args: ["--autoplay-policy=no-user-gesture-required"],
});
try {
  await play(browser);
} finally {
  const total = { GET: 0, POST: 0, WS: 0, sent: 0, received: 0 };
  for (const role of Object.values(traffic)) {
    for (const key of Object.keys(total)) total[key] += role[key];
  }
  console.table({ ...traffic, Total: total });
  await browser.close();
}
