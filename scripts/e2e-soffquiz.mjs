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
const backdropRequests = [];

function observe(page, role) {
  const meter = traffic[role] = { GET: 0, POST: 0, WS: 0, sent: 0, received: 0 };
  page.setDefaultTimeout(10_000);
  page.on("pageerror", (e) => failures.push(role + ": " + e.message));
  page.on("request", (req) => {
    const { pathname } = new URL(req.url());
    if (pathname.endsWith(".mp4")) backdropRequests.push(role);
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
    root.querySelector(".sofa-category").textContent = "Kungligheter och makthavare";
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
    // A sender may repeat the room code before the display gets its first frame.
    const NativeSocket = window.WebSocket;
    window.WebSocket = class extends NativeSocket {
      constructor(url, protocols) {
        super(url, protocols);
        const code = new URL(url).pathname.split("/")[3];
        queueMicrotask(() => window.onRoom.handler({ data: { code } }));
      }
    };
    window.effects = 0;
    window.locks = 0;
    window.saver = [];
    window.webapis = { appcommon: {
      AppCommonScreenSaverState: { SCREEN_SAVER_ON: 1, SCREEN_SAVER_OFF: 0 },
      setScreenSaver: (state) => window.saver.push(state),
    } };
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
      const sentinel = new EventTarget();
      sentinel.released = false;
      sentinel.release = async () => {
        if (sentinel.released) throw new Error("Already released");
        sentinel.released = true;
        window.locks--;
        sentinel.dispatchEvent(new Event("release"));
      };
      window.lock = sentinel;
      return sentinel;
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
        EventType: { SENDER_CONNECTED: "join", SENDER_DISCONNECTED: "leave", SHUTDOWN: "shutdown",
          VISIBILITY_CHANGED: "visibility", STANDBY_CHANGED: "standby" },
        VisibilityState: { NOT_VISIBLE: "hidden" }, StandbyState: { STANDBY: "asleep" },
        DisconnectReason: { REQUESTED_BY_SENDER: "user" }
      },
      CastReceiverContext: { getInstance: () => ({
      addEventListener: (type, handler) => { window.events[type] = handler; },
      getSenders: () => window.senders,
      getVisibilityState: () => window.castVisibility,
      getStandbyState: () => window.standby,
      stop: () => { window.stops++; window.events.shutdown(); },
      addCustomMessageListener: (channel, handler) => { window.onRoom = { channel, handler }; },
      start: () => { window.ready = true; }
    }) } } };`,
  }));
  await receiver.goto("/cast");
  await receiver.waitForFunction(() => window.ready && window.onRoom);
  assert.equal(await receiver.evaluate(() => window.onRoom.channel), "urn:x-cast:com.whoswiser.room");
  if (sender) {
    await sender.getByRole("button", { name: "Casta till tv" }).click();
    const sent = await sender.evaluate(() => window.sentRoom);
    assert.deepEqual(sent, { channel: "urn:x-cast:com.whoswiser.room", data: { code }, appId: "DF92C4B2" });
    await receiver.evaluate((message) => window.onRoom.handler(message), { data: sent.data });
  } else {
    await receiver.evaluate((code) => window.onRoom.handler({ data: { code } }), code);
  }
  assert.equal(await receiver.locator(".sofa-invite strong").innerText(), code);
  await receiver.getByText("Skanna för att spela och rösta").waitFor();
  assert.equal(await receiver.evaluate(() => window.locks), 1);
  await checkAwake(receiver);
  await receiver.evaluate(() => {
    window.events.leave({ senderId: "other", reason: "user" });
    window.senders = [];
    window.events.leave({ senderId: "phone", reason: "transport_closed" });
    window.senders = [{ id: "phone" }];
    window.events.join({ senderId: "phone" });
  });
  assert.equal(await receiver.evaluate(() => window.stops), 0, "Allow other senders and brief network drops");
}

async function checkAwake(receiver) {
  const active = () => receiver.waitForFunction(() => {
    const video = document.querySelector(".sofa-aurora");
    return window.locks === 1 && video && video.muted && video.loop && !video.paused &&
      video.currentTime > .1 && video.getBoundingClientRect().width === window.innerWidth;
  });
  await active();
  await receiver.evaluate(() => window.lock.release());
  await active();
  await receiver.evaluate(() => {
    window.standby = "asleep";
    window.events.standby();
  });
  assert.equal(await receiver.evaluate(() => window.locks), 0);
  assert.equal(await receiver.locator(".sofa-aurora").evaluate((video) => video.paused), true);
  await receiver.evaluate(() => {
    window.standby = "awake";
    window.castVisibility = "hidden";
    window.events.standby();
  });
  assert.equal(await receiver.evaluate(() => window.locks), 0);
  await receiver.evaluate(() => {
    window.castVisibility = "visible";
    window.events.visibility();
  });
  await active();
  assert.deepEqual(await receiver.evaluate(() => window.saver), [0, 1, 0]);
  await shot(receiver, "cast-awake");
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
  assert.equal(await receiver.evaluate(() => window.saver.at(-1)), 1);
  assert.equal(await receiver.locator("video.sofa-aurora").count(), 0);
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
      baseURL: base, viewport: { width, height }, reducedMotion: role === "Cast" ? "no-preference" : "reduce", hasTouch: width < 500,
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
  const hosted = base === "https://whoswiser.com";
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
  const checkCategory = async (expected) => {
    const categories = await Promise.all(all.map((page) => page.locator(".sofa-category").innerText()));
    assert.ok(categories[0] && categories[0] !== "Blandat", "Use the actual question category for a mixed quiz");
    assert.ok(categories.every((name) => name === (expected ?? categories[0])), "Category must match on every screen");
    return categories[0];
  };

  await host.goto("/join/abc45");
  const invitation = host.getByRole("link", { name: "Öppna i appen" });
  assert.equal(await invitation.getAttribute("href"), "whoswiser://join/ABC45");
  await shot(host, "invite");
  await host.goto("/pool");
  await host.getByRole("textbox", { name: "Rumskod" }).waitFor();
  assert.equal(host.url(), base + "/", "retired browser games return to the room entrance");
  assert.deepEqual(http, [], "no API calls for invitations or the landing page");
  await shot(host, "landing");
  await tv.goto("/");
  await tv.getByRole("textbox", { name: "Rumskod" }).waitFor();
  await tv.evaluate(() => document.fonts.ready);
  await shot(tv, "desktop");
  await host.getByRole("link", { name: "Starta quiz" }).click();
  await host.getByRole("textbox", { name: "Vad heter du?" }).fill("Värd");
  await host.getByText("Skapa rum").click();
  const code = await host.locator(".sofa-invite strong").innerText();
  assert.match(code, /^[A-HJKMNP-Z2-9]{6}$/);
  await tv.goto("/tv/" + code);
  await tv.locator(".sofa-invite img").waitFor();
  const png = PNG.sync.read(await tv.screenshot());
  const link = decode(new Uint8ClampedArray(png.data), png.width, png.height)?.data;
  assert.equal(link, base + "/play/" + code, "TV QR must point to the guest URL");
  await cast(receiver, code, hosted ? host : null);
  await host.getByText("Byt namn").click();
  await host.getByRole("textbox", { name: "Ditt namn i rummet" }).fill("Alex");
  await host.getByText("Spara namn").click();
  await tv.locator(".sofa-guests").getByText("Alex").waitFor();

  for (const [page, name] of guests) {
    if (page === otto) {
      await page.goto("/");
      await page.evaluate(code => localStorage.setItem("whoswiser:guest:" + code, "corrupt"), code);
      const input = page.getByRole("textbox", { name: "Rumskod" });
      await input.fill("AB");
      await page.getByText("Gå med i quizet").click();
      await page.getByRole("alert").waitFor();
      await input.fill(code.toLowerCase());
      await page.getByText("Gå med i quizet").click();
      await page.waitForURL(link);
    } else await page.goto(link);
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
    const beforeFrames = await receiver.locator(".sofa-aurora").evaluate(v => v.getVideoPlaybackQuality().totalVideoFrames);
    await sleep(idle);
    console.log(`Lobby idle for ${idle}ms. API requests: ${http.length - setupRequests}, WS sent: ${sent() - before}.`);
    assert.equal(http.length, setupRequests, "An idle lobby should make no HTTP requests");
    assert.equal(sent(), before, "An idle lobby should send no WebSocket messages");
    if (idle >= 1000 && idle < 290_000) {
      const frames = await receiver.locator(".sofa-aurora").evaluate(v => v.getVideoPlaybackQuality().totalVideoFrames);
      assert.ok(frames > beforeFrames, "The TV background should keep playing with no room traffic");
      assert.equal(await receiver.evaluate(() => window.locks), 1);
    }
  }
  const started = Date.now();
  await host.getByText("Starta quizet").click();
  for (let index = 0; index < total; index++) {
    await waitForAll('.sofa-stage[data-phase="question"]');
    const questions = await Promise.all(all.map((page) => page.locator(".sofa-stage h1").innerText()));
    assert.equal(new Set(questions).size, 1, "All five screens must show the same question");
    await checkCategory("Musik");
    if (index === 0) {
      await shot(mira, "phone");
      await shot(tv, "tv-question");
      await shot(receiver, "cast-question");
      await checkTV(tv);
    }
    const pick = index % 4;
    await mira.locator(".sofa-option").nth(pick).tap();
    await mira.locator(".sofa-option.chosen").waitFor();
    assert.equal(await mira.locator(".sofa-category").innerText(), "Musik");
    const privateOutcome = await mira.locator(".sofa-status").innerText();
    assert.ok(["Rätt! +1 poäng", "Fel svar"].includes(privateOutcome));
    await mira.locator(".sofa-fact").waitFor();
    assert.equal(await mira.locator(".sofa-picks").count(), 0, "A private verdict cannot reveal other players' choices");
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
    await checkCategory("Musik");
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
      assert.match(await page.locator(".sofa-option").nth((pick + 1) % 4).locator(".sofa-picks").innerText(), /Otto/);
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
  assert.equal(await receiver.locator(".sofa-aurora").evaluate((video) => video.paused), true);
  assert.equal(await receiver.evaluate(() => window.saver.at(-1)), 1);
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
  const click = (page, name) => page.getByRole("button", { name, exact: true }).click();
  const confirm = (page, name) => click(page.getByRole("dialog"), name);
  await vote(otto, "Kungligheter och makthavare", 2);
  await tv.getByText("2 frågor · 1 har röstat").waitFor();
  await click(host, "Starta quizet");
  await waitForAll('.sofa-stage[data-phase="question"]');
  await checkCategory("Kungligheter och makthavare");
  await checkTV(receiver);
  await shot(otto, "long-category");
  await shot(receiver, "long-category-tv");
  await click(host, "Avbryt quiz");
  await confirm(host, "Fortsätt spela");
  assert.equal(await mira.getByRole("button", { name: "Avbryt quiz" }).count(), 0);
  await mira.locator(".sofa-option").first().tap();
  await mira.locator(".sofa-option.chosen").waitFor();
  await click(host, "Avbryt quiz");
  await shot(host, "cancel");
  await confirm(host, "Avbryt quiz");
  for (const [page, name] of guests) {
    await page.getByText("Välkommen, " + name + "!").waitFor();
    await page.getByText("Värden avbröt quizet. Du är kvar i rummet.").waitFor();
  }
  for (const page of [host, tv, receiver]) {
    await page.getByText("10 frågor · 0 har röstat").waitFor();
    assert.equal(await page.locator(".sofa-invite strong").innerText(), code);
    assert.equal(await page.locator(".sofa-guests span").count(), 3);
  }
  assert.equal(await receiver.evaluate(() => window.locks), 1);
  await vote(otto, "Blandat", 1);
  await tv.getByText("1 fråga · 1 har röstat").waitFor();
  await host.getByText("Starta quizet").click();
  await waitForAll('.sofa-stage[data-phase="question"]');
  const mixed = await checkCategory();
  assert.equal(await receiver.evaluate(() => window.effects), beforeMute, "Muted Cast should stay quiet");
  await stopCast(receiver, code, hosted ? host : null);
  assert.deepEqual(backdropRequests, ["Cast"], "Only one download, none on phones or reduced-motion TVs");
  all.splice(all.indexOf(receiver), 1);
  for (const page of [host, mira, otto]) await page.locator(".sofa-option").first().tap();
  await waitForAll('.sofa-stage[data-phase="reveal"]');
  await checkCategory(mixed);
  const grouped = await host.locator(".sofa-option").first().locator(".sofa-picks").textContent();
  assert.deepEqual(grouped.split(" · ").sort(), ["Alex (du)", "Mira", "Otto"]);
  assert.equal(await host.locator(".sofa-option .sofa-picks").count(), 1);
  await host.getByText("Visa resultat").click();
  await waitForAll(".sofa-board");
  assert.equal(await receiver.evaluate(() => window.locks), 0);
  console.log("Cast stopped during the rematch. The host and guests finished the same game.");
  assert.ok((await tv.locator(".sofa-board").innerText()).includes("Alex"));
  await checkDisconnectTimeout(receiver);
  assert.deepEqual(failures, []);
  assert.deepEqual(http, ["Host POST /api/users", "Host POST /api/rooms",
    "Host POST /api/rooms/" + code + "/participation", "Host POST /api/rooms/" + code + "/rematch",
    "Host POST /api/rooms/" + code + "/cancel"],
    "Unexpected room polling or HTTP move");
  assert.ok(sockets.every((path) => path === "/api/rooms/" + code + "/ws"));
  for (const [role, meter] of Object.entries(traffic)) {
    assert.equal(meter.WS, role === "Mira" ? 2 : 1, role + " unexpected room connection count");
    assert.ok(meter.received >= total * 2 + 2, role + " missing live updates");
  }

  const previous = http.length;
  await click(host, "Spela igen");
  await vote(mira, "Djur", 3);
  await tv.getByText("3 frågor · 1 har röstat").waitFor();
  await click(mira, "Lämna quizet");
  await confirm(mira, "Stanna kvar");
  await click(mira, "Lämna quizet");
  await shot(mira, "leave");
  await confirm(mira, "Lämna quizet");
  await mira.getByText("Du har lämnat quizet.").waitFor();
  await tv.getByText("2 i soffan").waitFor();
  await tv.getByText("10 frågor · 0 har röstat").waitFor();
  await mira.goto(link);
  await mira.getByLabel("Vad heter du?").fill("Mira");
  await click(mira, "Hoppa in");
  await tv.getByText("3 i soffan").waitFor();
  await click(host, "Starta quizet");
  await waitForAll('.sofa-stage[data-phase="question"]');
  for (const page of [host, mira]) await page.locator(".sofa-option").first().tap();
  await tv.getByText("2 av 3 har svarat").waitFor();
  await click(host, "Spelare (3)");
  assert.equal(await host.getByRole("button", { name: "Ta bort Alex" }).count(), 0);
  await shot(host, "players");
  await click(host, "Ta bort Otto");
  await confirm(host, "Avbryt");
  await click(host, "Spelare (3)");
  await click(host, "Ta bort Otto");
  await shot(host, "kick");
  await confirm(host, "Ta bort");
  await otto.getByText("Värden tog bort dig från quizet.").waitFor();
  for (const page of [host, mira, tv]) {
    await page.locator('.sofa-stage[data-phase="reveal"]').waitFor();
    assert.ok(!(await page.locator(".sofa-guests").innerText()).includes("Otto"));
  }
  await click(host, "Avbryt quiz");
  await confirm(host, "Avbryt quiz");
  await tv.getByText("2 i soffan").waitFor();
  await otto.goto(link);
  await otto.getByText("Värden tog bort dig från quizet.").waitFor();
  assert.deepEqual(http.slice(previous), ["Host POST /api/rooms/" + code + "/rematch",
    "Mira POST /api/rooms/" + code + "/leave", "Host POST /api/rooms/" + code + "/kick",
    "Host POST /api/rooms/" + code + "/cancel"]);
  assert.deepEqual(failures, []);
  console.log("Category, cancel, leave, rejoin and host removal checks passed.");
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
