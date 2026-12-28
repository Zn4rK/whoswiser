/**
 * Start the built web app with npm run dev:worker, then run
 * node scripts/e2e-soffquiz.mjs [http://127.0.0.1:8787]
 * CHROME selects an executable, SOFFQUIZ_SCREENSHOTS an optional PNG directory.
 * SOFFQUIZ_IDLE_MS adds quiet lobby time before play, e.g. 15000 for hibernation.
 * Host commands use the native HTTP contract. Four Chrome contexts run the guests, TV and Cast.
 * Traffic is measured on the client. Static assets and the Cast SDK are excluded.
 */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium, request } from "playwright-core";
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
const topicRequests = [];
const responseTimes = {};

function observe(page, role) {
  const meter = traffic[role] = { GET: 0, POST: 0, WS: 0, sent: 0, received: 0 };
  page.setDefaultTimeout(10_000);
  page.on("pageerror", (e) => failures.push(role + ": " + e.message));
  page.on("request", (req) => {
    const { pathname } = new URL(req.url());
    if (pathname.endsWith(".mp4")) backdropRequests.push(role);
    if (/\/assets\/topics-.*\.bin$/.test(pathname)) topicRequests.push(role);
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
    ws.on("framereceived", ({ payload }) => {
      meter.received++;
      if (typeof payload !== "string" || !payload.includes('"yourElapsedMs"')) return;
      const view = JSON.parse(payload);
      if (view.you !== role || !Number.isInteger(view.choice) || role === "TV" || role === "Cast") {
        failures.push(role + ": received a response time without a personal answer");
      }
      responseTimes[role] = view.yourElapsedMs;
    });
    ws.on("socketerror", () => failures.push(role + ": socket error"));
  });
}

async function shot(page, name) {
  if (!output) return;
  // Finish control transitions so the captured selection matches the submitted vote.
  await page.screenshot({ path: join(output, name + ".png"),
    animations: name === "vote" || name === "join" ? "disabled" : "allow" });
}

// CSS reserves space even when a background fails to load. Decode the actual
// sheet and compare its crop across the ballot, vote summary and question.
async function topicPoster(container) {
  const still = container.locator("[data-still]");
  await still.waitFor();
  return still.evaluate(async node => {
    const { backgroundImage, backgroundPosition } = getComputedStyle(node);
    const url = backgroundImage.match(/^url\("([^"]+\.webp)"\)$/)?.[1];
    if (!url) throw new Error("Missing 3D topic poster");
    const image = new Image();
    image.src = url;
    await image.decode();
    return { url, position: backgroundPosition };
  });
}

async function checkTV(page) {
  const { dw, dh } = await page.locator("#app").evaluate((root) => ({
    dw: root.scrollWidth - root.clientWidth, dh: root.scrollHeight - root.clientHeight,
  }));
  assert.ok(dw <= 1 && dh <= 1, `TV must fit on screen, overflow ${dw} × ${dh}`);
  assert.equal(await page.locator(".sofa-elapsed").count(), 0, "Never show a personal time on a public screen");
}

async function checkResponseTime(page, elapsedMs) {
  assert.ok(Number.isInteger(elapsedMs) && elapsedMs >= 0);
  const timer = page.locator(".sofa-question h1 + .sofa-answer-note .sofa-elapsed");
  const expected = (Math.round(elapsedMs / 100) / 10).toFixed(1).replace(".", ",");
  assert.equal(await timer.textContent(), "Din svarstid · " + expected + " s");
  assert.equal(await page.locator(".sofa-elapsed").count(), 1);
  assert.ok(await timer.evaluate(el => {
    const box = selector => document.querySelector(selector).getBoundingClientRect();
    const note = box(".sofa-answer-note"), card = box(".sofa-paper");
    const root = document.querySelector("#app");
    return el.querySelector("svg") && box(".sofa-question h1").bottom <= note.top + 1 &&
      note.bottom <= card.bottom + 1 && card.bottom <= box(".sofa-options").top + 1 &&
      note.left >= card.left && note.right <= card.right && root.scrollWidth <= root.clientWidth + 1;
  }), "The timer and explanation must fit between the prompt and choices, inside the card");
}

async function checkType(page) {
  const { topic, prompt, answer, timer } = await page.locator(".sofa-stage").evaluate(async stage => {
    await document.fonts.ready;
    function type(selector) {
      const css = getComputedStyle(stage.querySelector(selector));
      return {
        family: css.fontFamily.split(",")[0].replaceAll('"', ""),
        weight: Number(css.fontWeight),
        size: parseFloat(css.fontSize),
        numbers: css.fontVariantNumeric,
      };
    }
    return { topic: type(".sofa-topic"), prompt: type("h1"), answer: type(".sofa-option > span"), timer: type(".sofa-seconds") };
  });
  assert.equal(topic.family, prompt.family);
  assert.equal(topic.weight, 600);
  assert.equal(prompt.family, "Familjen Grotesk Variable");
  assert.equal(answer.family, prompt.family);
  assert.equal(prompt.weight, 625);
  assert.equal(answer.weight, 500);
  assert.ok(answer.size < prompt.size && topic.size < prompt.size, "The question should be the main text");
  assert.equal(timer.family, prompt.family);
  assert.equal(timer.numbers, "tabular-nums");
  const markers = await page.locator(".sofa-option b").evaluateAll(nodes =>
    nodes.map(node => getComputedStyle(node).backgroundColor));
  assert.equal(markers.length, 4);
  assert.equal(new Set(markers).size, 1, "Unanswered choices should have equal visual weight");
}

async function checkHeading(page) {
  const box = await page.locator(".sofa-question").evaluate(card => {
    const bounds = selector => card.querySelector(selector).getBoundingClientRect();
    const heading = bounds(".sofa-heading");
    const prompt = bounds("h1");
    const status = bounds("header");
    const icon = bounds(".subject-icon");
    return {
      inset: icon.left - prompt.left,
      align: getComputedStyle(card.querySelector("h1")).textAlign,
      gap: prompt.top + parseFloat(getComputedStyle(card.querySelector("h1")).paddingTop) - heading.bottom,
      fits: heading.right <= status.left || heading.top >= status.bottom - 1,
      overflow: Math.max(...[...card.querySelectorAll(".sofa-heading, .sofa-topic, h1")].map(el => el.scrollWidth - el.clientWidth)),
    };
  });
  assert.equal(box.align, "left");
  assert.ok(Math.abs(box.inset) <= 1 && box.gap > 0 && box.fits && box.overflow <= 1, JSON.stringify(box));
}

// Exercise the real TV renderer with fixed text. Long names and facts in the live
// game may legitimately require the layout to shrink, so measure a known round.
async function checkTVReveal(browser) {
  const page = await browser.newPage({ locale: "sv-SE", baseURL: base, viewport: { width: 1280, height: 720 }, reducedMotion: "reduce" });
  const room = {
    code: "ABC234", language: "sv", game: 1, phase: "question", index: 0, total: 7, serverNow: 1,
    players: ["Alex", "Mira", "Nils", "Elsa"].map(name => ({ name, score: 0 })),
    answered: 0, correctChoice: null, you: null, choice: null, yourAnswerCorrect: null,
    question: {
      round: 0, index: 0, total: 7, startsAt: 0, serverNow: 1, timeLimitMs: 20_000,
      category: "Musik", topic: "Gitarrhjältar", question: "I vilken amerikansk stad föddes gitarristen Jimi Hendrix?",
      options: ["Detroit", "Memphis", "Chicago", "Seattle"],
    },
  };
  let socket;
  await page.routeWebSocket("**/api/rooms/**", ws => {
    socket = ws;
    ws.send(JSON.stringify(room));
  });
  const boxes = () => page.locator(".sofa-stage h1, .sofa-option").evaluateAll(nodes =>
    nodes.map(node => {
      const { x, y, width, height } = node.getBoundingClientRect();
      return { x, y, width, height };
    }));
  await page.goto("/tv/" + room.code);
  async function checkLayout(prefix, correctChoice, explanation) {
    await page.locator('.sofa-stage[data-phase="question"][data-started="true"]').waitFor();
    await page.evaluate(() => document.fonts.ready);
    await checkTV(page);
    if (prefix === "wrapped") {
      const lines = await page.locator(".sofa-option > span").first().evaluate(span =>
        span.offsetHeight / parseFloat(getComputedStyle(span).lineHeight));
      assert.ok(lines > 1.5, "The wrapped fixture must actually use at least two lines");
    }
    await checkHeading(page);
    await shot(page, `${prefix}-question`);
    const before = await boxes();
    const choices = [3, 0, 1, 2];
    socket.send(JSON.stringify({
      ...room, phase: "reveal", serverNow: room.serverNow + 5000, answered: choices.length, correctChoice,
      players: room.players.map(({ name }, i) => ({ name, score: Number(choices[i] === correctChoice), choice: choices[i] })),
      details: { explanation, difficulty: "medium", source: null },
    }));
    await page.locator(".sofa-fact").waitFor();
    await checkTV(page);
    await checkHeading(page);
    assert.ok(await page.locator(".sofa-summary .sofa-guests").evaluate(list =>
      list.children.length === 4 && list.offsetHeight <= list.parentElement.clientHeight + 1),
      "Four short names and their scores should fit on one row next to the explanation");
    await shot(page, `${prefix}-reveal`);
    const after = await boxes();
    assert.equal(before.length, 5);
    assert.equal(after.length, 5);
    for (const [i, rect] of before.entries()) {
      for (const [edge, value] of Object.entries(rect)) {
        assert.ok(Math.abs(value - after[i][edge]) <= 1,
          `TV ${prefix} ${i ? "answer " + i : "prompt"} shifted on reveal: ${edge} ${value} → ${after[i][edge]}`);
      }
    }
  }
  await checkLayout("fixed", 3, "Hendrix föddes 1942.");
  // A two-line answer needs the same space before and after Mira's name appears.
  room.serverNow = 10_000;
  room.index = 1;
  room.question = {
    ...room.question, serverNow: room.serverNow, startsAt: room.serverNow, index: room.index, topic: "Musikvideor",
    question: "Vilken musikvideo var den första som visades när MTV startade 1981?",
    options: ["Video Killed the Radio Star (The Buggles)", "Take on Me", "Thriller", "Eye of the Tiger"],
  };
  socket.send(JSON.stringify(room));
  await checkLayout("wrapped", 0, "Låten spelades in av The Buggles.");

  // Many people may pick the same answer. The phone wraps whole tags and
  // Cast cycles the actual rows, even if several people have the same initial.
  const names = ["Alex", "Alicia", "Andreas", "Anna-Lisa", "Alexandra", "Astrid", "Anne Maj"];
  const crowded = {
    ...room, phase: "reveal", serverNow: 25_001, index: 2, answered: names.length,
    correctChoice: 0, players: names.map(name => ({ name, score: 1, choice: 0 })),
    question: { ...room.question, index: 2, category: "Fordon och resor", topic: "Jaktflygplan",
      question: "Vem konstruerade det brittiska jaktflygplanet Spitfire?",
      options: ["Reginald Mitchell", "Geoffrey de Havilland", "Frank Whittle", "Sydney Camm"] },
  };
  socket.send(JSON.stringify(crowded));
  await page.locator(".sofa-option .sofa-pick").nth(names.length - 1).waitFor();
  await checkHeading(page);
  await checkTV(page);
  await shot(page, "crowd-tv");
  const stable = await boxes();
  const track = page.locator(".sofa-pick-list");
  await page.waitForFunction(() => document.querySelector(".sofa-pick-list").style.transform.includes("translateY"), null, { timeout: 5000 });
  assert.deepEqual(await boxes(), stable, "Showing more votes must not shift the question and answers");
  assert.deepEqual(await track.locator(".sofa-pick").allTextContents(), names);
  const scoreTrack = page.locator(".sofa-player-window .sofa-guests");
  assert.deepEqual(await scoreTrack.locator(".score-name").allTextContents(), names);
  await page.waitForFunction(() => document.querySelector(".sofa-guests").style.transform.includes("translateY"));
  await shot(page, "crowd-tv-next");

  const phone = await browser.newPage({ locale: "sv-SE", baseURL: base, viewport: { width: 320, height: 640 }, reducedMotion: "reduce" });
  const explanation = "Dwight D. Eisenhower var överbefälhavare för de allierade styrkorna i Europa. Han valdes till USA:s president 1952.";
  const personal = {
    ...crowded, you: "Alicia", choice: 0, yourAnswerCorrect: true, yourElapsedMs: 1432,
    details: { explanation, difficulty: "medium", source: null },
    question: { ...crowded.question, category: "Kungligheter och makthavare", topic: "Generaler som presidenter",
      question: "Vilken amerikansk president hade varit de allierades överbefälhavare i Europa under andra världskriget?",
      options: ["Dwight D. Eisenhower", "Harry S. Truman", "John F. Kennedy", "Gerald Ford"] },
  };
  let guest;
  await phone.routeWebSocket("**/api/rooms/**", ws => {
    guest = ws;
    ws.send(JSON.stringify(personal));
  });
  await phone.goto("/play/" + room.code);
  await phone.locator(".sofa-pick").nth(names.length - 1).waitFor();
  await phone.evaluate(() => document.fonts.ready);
  await checkHeading(phone);
  await checkResponseTime(phone, 1432);
  assert.equal(await phone.getByText(explanation, { exact: true }).count(), 1);
  assert.equal(await phone.locator(".sofa-pick[data-self=true]").innerText(), "Alicia (du)");
  assert.ok(await phone.locator(".sofa-pick-list").evaluate(list => {
    const pills = Array.from(list.children);
    return pills[0].offsetTop < pills.at(-1).offsetTop && pills.every(p => p.scrollWidth <= p.clientWidth + 1);
  }));
  await shot(phone, "crowd-phone");
  await phone.setViewportSize({ width: 568, height: 320 });
  await checkResponseTime(phone, 1432);
  await phone.locator(".sofa-option").last().scrollIntoViewIfNeeded();
  guest.send(JSON.stringify({
    ...personal, index: 3, choice: null, yourAnswerCorrect: null, yourElapsedMs: undefined,
    players: personal.players.map(p => p.name === "Alicia" ? { ...p, score: 0, choice: null } : p),
    answered: names.length - 1, question: { ...personal.question, index: 3 },
  }));
  await phone.getByText("Tiden är ute").waitFor();
  assert.equal(await phone.locator(".sofa-elapsed").count(), 0);
  assert.equal(await phone.locator(".sofa-question .sofa-explanation").textContent(), explanation);
  assert.equal(await phone.locator("#app").evaluate(root => root.scrollTop), 0);

  // Hold back the reply so a fast local socket cannot conceal missing press feedback.
  await phone.setViewportSize({ width: 390, height: 844 });
  const open = {
    ...room, index: 4, serverNow: 30_000, you: "Alicia",
    players: names.map(name => ({ name, score: 1 })),
    question: { ...room.question, index: 4, startsAt: 30_000, serverNow: 30_000 },
  };
  const submissions = [];
  guest.onMessage(data => submissions.push(JSON.parse(data)));
  guest.send(JSON.stringify(open));
  const answer = phone.locator("button.sofa-option").nth(1);
  await phone.locator("button.sofa-option:enabled").first().waitFor();
  await answer.hover();
  await phone.mouse.down();
  const badge = () => answer.locator("b").evaluate(el => getComputedStyle(el).backgroundColor);
  assert.equal(await badge(), "rgb(118, 52, 166)", "A press should be visible before release");
  assert.equal(submissions.length, 0);
  await phone.mouse.up();
  await phone.locator("button.sofa-option.pending").waitFor();
  await phone.locator("button.sofa-option").last().click({ force: true });
  await shot(phone, "phone-pending");
  assert.equal(await phone.locator(".sofa-option:disabled").count(), 4);
  assert.equal(await phone.locator(".sofa-option:is(.right,.wrong), .sofa-answer-note").count(), 0);
  assert.equal(await badge(), "rgb(118, 52, 166)");
  assert.deepEqual(submissions.map(move => move.choice), [1]);
  guest.send(JSON.stringify({ ...open, serverNow: 30_800, choice: 1, yourAnswerCorrect: false, yourElapsedMs: 800 }));
  await phone.locator("button.sofa-option.chosen.wrong").waitFor();
  assert.equal(await badge(), "rgb(171, 48, 82)");
  assert.equal(await answer.locator("b").evaluate(el => getComputedStyle(el).animationName), "none");
  await phone.close();

  // A receiver without the local video should still have soft lighting, then
  // switch to a static background as soon as reduced motion is requested.
  await page.route("**/*.mp4", route => route.fulfill({ status: 404, body: "" }));
  const missing = page.waitForResponse(response => response.url().endsWith(".mp4") && response.status() === 404);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await missing;
  await checkBackdrop(page, true);
  await checkTV(page);
  const icon = page.locator(".sofa-heading .subject-icon");
  await icon.locator("canvas").waitFor();
  const held = await icon.locator("canvas").evaluate(canvas => canvas.toDataURL());
  await page.waitForTimeout(140);
  assert.ok(await icon.locator("canvas").evaluate((canvas, previous) => canvas.toDataURL() === previous, held),
    "Loading a past question should hold its final pose");
  // Use one known intro to check actual pixels, including a repeated category/title.
  socket.send(JSON.stringify({
    ...room, index: 3, question: { ...room.question, index: 3, topic: "Musik", startsAt: room.serverNow + 650 },
  }));
  await page.locator('.sofa-stage[data-started="false"] .sofa-topic canvas').waitFor();
  const moving = await icon.locator("canvas").evaluate(canvas => canvas.toDataURL());
  await page.waitForFunction(previous => document.querySelector(".sofa-topic canvas").toDataURL() !== previous,
    moving, { polling: 60, timeout: 1500 });
  await page.locator('.sofa-stage[data-started="true"]').waitFor();
  await checkHeading(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await icon.locator("canvas").waitFor({ state: "detached" });
  await topicPoster(icon);
  await page.waitForFunction(() => !document.querySelector("#app").classList.contains("sofa-lit"));
  await checkBackdrop(page, false);

  // The TV advances whole rows without hiding later arrivals or moving the QR.
  const lobby = { ...room, phase: "lobby", index: -1, game: 2, question: null, players: [] };
  socket.send(JSON.stringify(lobby));
  const qr = page.locator(".sofa-invite img");
  await qr.evaluate(img => img.decode());
  const anchor = await qr.boundingBox();
  const players = names.concat("Hanna", "Maja", "Noel").map(name => ({ name, score: 0 }));
  socket.send(JSON.stringify({ ...lobby, players }));
  const roster = page.locator(".sofa-roster .sofa-guests");
  await roster.locator("span").nth(9).waitFor();
  assert.deepEqual(await roster.locator("span").allTextContents(), players.map(p => p.name));
  await page.waitForFunction(() => document.querySelector(".sofa-guests").style.transform.includes("translateY"));
  assert.deepEqual(await qr.boundingBox(), anchor);
  await checkTV(page);

  // Six players leave a single last place on the second page below the podium.
  socket.send(JSON.stringify({ ...lobby, phase: "finished", index: 7,
    players: players.slice(0, 6).map((player, i) => ({ ...player, score: 6 - i })) }));
  const remaining = page.locator(".sofa-board li:not([data-step]) > span");
  await remaining.nth(1).waitFor();
  const podium = page.locator(".sofa-board li[data-step]").first();
  const position = await podium.boundingBox();
  assert.deepEqual(await remaining.allTextContents(), ["Anna-Lisa", "Alexandra"]);
  await remaining.filter({ hasText: "Astrid" }).waitFor();
  assert.deepEqual(await remaining.allTextContents(), ["Astrid"]);
  assert.deepEqual(await podium.boundingBox(), position);
  await checkTV(page);
  await page.close();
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

async function cast(receiver, code) {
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
      start: (options) => { window.ready = true; window.disableIdleTimeout = options?.disableIdleTimeout; }
    }) } } };`,
  }));
  await receiver.goto("/cast");
  await receiver.waitForFunction(() => window.ready && window.onRoom);
  assert.equal(await receiver.evaluate(() => window.disableIdleTimeout), true, "Cast must disable its idle timer");
  assert.equal(await receiver.evaluate(() => window.onRoom.channel), "urn:x-cast:com.whoswiser.room");
  await receiver.evaluate((code) => window.onRoom.handler({ data: { code } }), code);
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

// Verify playback as well as the fallback, so a stopped video cannot pass as motion.
async function checkBackdrop(page, moving) {
  const state = await page.locator("#app").evaluate(root => {
    const video = root.querySelector(".sofa-aurora");
    const fallback = getComputedStyle(root, "::after");
    return {
      video: video && !video.hidden && !video.paused ? video.currentTime : null,
      gradient: fallback.animationName === "sofa-drift" && fallback.animationPlayState === "running",
      transform: fallback.transform,
    };
  });
  assert.equal(state.video !== null || state.gradient, moving, "TV lighting must follow activity and reduced motion");
  if (state.video !== null) {
    await page.waitForFunction(time => document.querySelector(".sofa-aurora").currentTime !== time, state.video);
  } else if (state.gradient) {
    await page.waitForFunction(before => getComputedStyle(document.querySelector("#app"), "::after").transform !== before, state.transform);
  }
}

// A playing video can be hidden behind a solid layer or too faint to see.
// Compare the actual display edges, away from player names, timers and the owl.
async function checkVisibleMotion(page) {
  const first = PNG.sync.read(await page.screenshot());
  await sleep(1750);
  const second = PNG.sync.read(await page.screenshot());
  let samples = 0, changed = 0;
  for (let y = 0; y < first.height; y += 6) {
    for (const x of [10, first.width - 11]) {
      const start = 4 * (y * first.width + x);
      samples++;
      if ([0, 1, 2].some(channel =>
        Math.abs(first.data[start + channel] - second.data[start + channel]) >= 7)) changed++;
    }
  }
  assert.ok(changed / samples > .24, "The light must visibly move at the edges of the screen");
}

async function checkAwake(receiver) {
  const active = () => receiver.waitForFunction(() => {
    const video = document.querySelector(".sofa-aurora");
    return window.locks === 1 && video && video.muted && video.loop && !video.paused &&
      video.currentTime > .1 && video.getBoundingClientRect().width === window.innerWidth;
  });
  await active();
  await receiver.waitForSelector("#app.sofa-playing");
  await checkVisibleMotion(receiver);
  await receiver.locator(".sofa-aurora").evaluate(video => video.pause());
  await receiver.waitForSelector("#app.sofa-lit:not(.sofa-playing)");
  await checkBackdrop(receiver, true);
  await checkTV(receiver);
  await receiver.locator(".sofa-aurora").evaluate(video => video.play());
  await receiver.waitForSelector("#app.sofa-playing");
  await receiver.evaluate(() => window.lock.release());
  await active();
  await receiver.evaluate(() => {
    window.standby = "asleep";
    window.events.standby();
  });
  const sofa = receiver.locator(".sofa-roster .piece");
  await sofa.locator("canvas").waitFor({ state: "hidden" });
  await sofa.locator("img").waitFor({ state: "visible" });
  assert.equal(await receiver.evaluate(() => window.locks), 0);
  assert.equal(await receiver.locator(".sofa-aurora").evaluate((video) => video.paused), true);
  await checkBackdrop(receiver, false);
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
  await sofa.locator("canvas").waitFor({ state: "visible" });
  assert.deepEqual(await receiver.evaluate(() => window.saver), [0, 1, 0]);
  await shot(receiver, "cast-awake");
}

async function stopCast(receiver, code) {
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
  await checkBackdrop(receiver, false);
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

// Use Playwright's standalone HTTP context. A browser adds Origin and Sec-Fetch
// headers to same-site POSTs, which must be rejected even with a valid token.
const nativeTraffic = { GET: 0, POST: 0, WS: 0, sent: 0, received: 0 };
async function nativeHost(client) {
  const headers = { "X-WhosWiser-Client": "android", "X-Question-Language": "sv" };
  async function post(path, data, browserHeaders) {
    nativeTraffic.POST++;
    const response = await client.post("/api/" + path, {
      headers: { ...headers, ...browserHeaders }, data, maxRedirects: 0, timeout: 10_000,
    });
    const body = await response.json();
    if (browserHeaders) {
      assert.equal(response.status(), 403, "Browser must not control rooms via " + path);
      assert.equal(body.error.code, "app_required");
    } else {
      assert.equal(response.status(), 200, path + " failed: " + body.error?.message);
    }
    return body;
  }
  const { token } = await post("users", { name: "Värd" });
  assert.ok(token);
  headers.Authorization = "Bearer " + token;
  const duel = await client.post("/api/duels", { headers, data: {} });
  nativeTraffic.POST++;
  assert.equal(duel.status(), 403, "Guest room hosts cannot challenge other players");
  assert.equal((await duel.json()).error.code, "account_required");
  const friends = await client.get("/api/friends", { headers });
  nativeTraffic.GET++;
  assert.equal(friends.status(), 403, "Room hosts need an account to see a friend list");
  assert.equal((await friends.json()).error.code, "account_required");
  if (base === "https://whoswiser.com") {
    const testOnly = await client.post("/api/auth/test-account", { headers, data: {} });
    nativeTraffic.POST++;
    assert.equal(testOnly.status(), 404, "The simulator login must not be deployed");
  }
  await post("rooms", { play: true }, { Origin: base });
  let view = await post("rooms", { play: true });
  const { code } = view;
  assert.match(code, /^[A-HJKMNP-Z2-9]{6}$/);
  assert.equal(view.phase, "lobby");
  assert.equal(view.you, "Värd");
  const prefix = "rooms/" + code + "/";
  await post(prefix + "next", { game: view.game, index: view.index }, { "Sec-Fetch-Mode": "cors" });
  async function move(action, body = {}) {
    view = await post(prefix + action, { game: view.game, ...body });
    assert.equal(view.code, code);
    return view;
  }
  return { code, move, next: () => move("next", { index: view.index }) };
}

async function play(browser, client) {
  const screen = async (role, width, height) => {
    const context = await browser.newContext({
      locale: "sv-SE", baseURL: base, viewport: { width, height }, reducedMotion: role === "Cast" || role === "Mira" ? "no-preference" : "reduce", hasTouch: width < 500,
    });
    const page = await context.newPage();
    observe(page, role);
    return page;
  };
  const all = await Promise.all([
    screen("TV", 1280, 720), screen("Cast", 1080, 640),
    screen("Mira", 390, 844), screen("Otto", 360, 740),
  ]);
  const [tv, receiver, mira, otto] = all;
  const hosted = base === "https://whoswiser.com";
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

  // Inspect the DOM update of the local choice separately from the server verdict.
  const timings = [];
  await mira.addInitScript(() => {
    document.addEventListener("click", event => {
      const button = event.target.closest(".sofa-option");
      if (!button) return;
      const at = performance.now();
      window.answerTiming = {};
      const observer = new MutationObserver(() => {
        if (button.classList.contains("pending")) {
          window.answerTiming.locked = button.disabled;
          window.answerTiming.local = performance.now() - at;
          window.answerTiming.pressed = button.getAttribute("aria-pressed") === "true" &&
            !button.matches(".right, .wrong") && !button.querySelector("svg");
          window.answerTiming.badge = getComputedStyle(button.querySelector("b")).backgroundColor;
          window.answerTiming.transition = getComputedStyle(button).transitionProperty;
        }
        if (button.classList.contains("chosen")) {
          window.answerTiming.verdict = performance.now() - at;
          const badge = getComputedStyle(button.querySelector("b"));
          window.answerTiming.animation = badge.animationName;
          window.answerTiming.delay = badge.animationDelay;
          observer.disconnect();
        }
      });
      observer.observe(button, { attributes: true });
    }, true);
  });
  const checkPiecePoster = async (page, name) => {
    const src = await page.locator(".feature-heading > .piece img").evaluate(async image => {
      await image.decode();
      return image.currentSrc;
    });
    assert.ok(new URL(src).pathname.startsWith("/assets/" + name + "-") && src.endsWith(".webp"), src);
  };
  await mira.goto("/play?lang=sv");
  await mira.locator(".feature-heading > .piece canvas").waitFor();
  await checkPiecePoster(mira, "code");
  await mira.goto("/join/abc45");
  const invitation = mira.getByRole("link", { name: "Öppna i appen" });
  assert.equal(await invitation.getAttribute("href"), "whoswiser://join/ABC45");
  await mira.getByRole("button", { name: "Android" }).click();
  await mira.getByRole("link", { name: "Google Play" }).waitFor();
  await mira.getByText(/Ni behöver varsitt konto/).waitFor();
  await shot(mira, "invite");
  for (const entry of ["/", "/play"]) {
    await mira.goto(entry);
    await mira.getByRole("textbox", { name: "Rumskod" }).fill("abc45");
    await mira.locator("form button").click();
    await mira.waitForURL(base + "/join/ABC45");
    assert.equal(await invitation.getAttribute("href"), "whoswiser://join/ABC45");
  }
  await tv.goto("/join/abc45?lang=sv&ignored=1");
  const scan = tv.locator(".invite-qr img");
  await scan.evaluate(image => image.decode());
  const invitePNG = PNG.sync.read(await scan.screenshot());
  assert.equal(decode(new Uint8ClampedArray(invitePNG.data), invitePNG.width, invitePNG.height)?.data,
    base + "/join/ABC45?lang=sv", "A duel QR code keeps only the code and language");
  const host = await nativeHost(client);
  const { code } = host;
  for (const path of ["/pool", "/host", "/host/" + code]) {
    await mira.goto(path);
    await mira.getByRole("textbox", { name: "Rumskod" }).waitFor();
    assert.equal(mira.url(), base + "/", path + " must return to the guest entrance");
    assert.equal(await mira.locator('a[href^="/host"]').count(), 0);
    assert.equal(await mira.getByText(/^(Starta quiz(et)?|Skapa rum|Casta till tv)$/).count(), 0);
  }
  assert.deepEqual(http, [], "no API calls for invitations or the landing page");
  assert.deepEqual(sockets, [], "retired browser games must not connect to a room");
  await mira.goto("/");
  await mira.getByRole("textbox", { name: "Rumskod" }).waitFor();
  await mira.evaluate(() => document.fonts.ready);
  await shot(mira, "landing");
  const models = [];
  const trackModels = request => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith(".bin")) models.push(path);
  };
  tv.on("request", trackModels);
  await tv.goto("/?lang=sv");
  await tv.getByRole("textbox", { name: "Rumskod" }).waitFor();
  await tv.evaluate(() => document.fonts.ready);
  await shot(tv, "desktop");
  const owl = tv.locator(".owl");
  const gesture = tv.getByRole("button", { name: "Snurra på ugglan" });
  assert.equal(await gesture.count(), 0, "Reduced motion leaves a still owl");
  assert.deepEqual(models, [], "Reduced motion skips all 3D downloads");
  const bounds = await owl.boundingBox();
  await tv.emulateMedia({ reducedMotion: "no-preference" });
  const canvas = owl.locator("canvas");
  await canvas.waitFor({ state: "visible", timeout: 8000 });
  // The mesh retains its final pose on the GPU. Sample the canvas itself to
  // distinguish movement, rest and a fresh gesture from a CSS visibility change.
  const snapshot = () => canvas.evaluate(el => el.toDataURL());
  const checkGesture = async () => {
    const start = await snapshot();
    await tv.waitForFunction(previous => document.querySelector(".owl canvas").toDataURL() !== previous,
      start, { polling: 120, timeout: 3500 });
    await tv.waitForTimeout(2060);
    const settled = await snapshot();
    await tv.waitForTimeout(180);
    assert.equal((await snapshot()) === settled, true, "Owl holds a still pose between gestures");
    return settled;
  };
  const neutral = await checkGesture();
  await gesture.click();
  await tv.waitForFunction(previous => document.querySelector(".owl canvas").toDataURL() !== previous,
    neutral, { polling: 120, timeout: 3500 });
  await checkGesture();
  assert.ok(await canvas.isVisible(), "The mesh stays mounted between gestures");
  assert.deepEqual(await owl.boundingBox(), bounds, "Both owl gestures keep the landing layout stable");
  await tv.locator(".mode-list").scrollIntoViewIfNeeded();
  const moving = tv.locator(".mode-list .piece canvas");
  assert.equal(await moving.count(), 3);
  await Promise.all((await moving.all()).map(async el => {
    await el.waitFor({ state: "visible", timeout: 8000 });
    await el.evaluate(async element => {
      const gl = element.getContext("webgl");
      if (!gl) throw new Error("Missing WebGL game piece");
      // Check the pixels as well as draw calls. A permanently redrawn still
      // and a hidden or empty buffer would both defeat the purpose.
      const draw = gl.drawElements;
      let drawn = 0;
      gl.drawElements = function (...args) { drawn++; return draw.apply(this, args); };
      const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
      try {
        const start = element.toDataURL();
        const deadline = performance.now() + 12000;
        do {
          await pause(120);
          if (performance.now() > deadline) throw new Error("Game piece never moved");
        } while (!drawn || element.toDataURL() === start);
        await pause(1800);
        const rest = drawn;
        await pause(240);
        if (drawn !== rest) throw new Error("Game piece is redrawing at rest");
      } finally { gl.drawElements = draw; }
    });
  }));
  assert.equal(new Set(models).size, 4, "One mesh per character or game piece");
  assert.equal(models.length, 4, "Repeated gestures reuse the downloaded meshes");
  tv.off("request", trackModels);
  await tv.emulateMedia({ reducedMotion: "reduce" });
  await canvas.waitFor({ state: "hidden", timeout: 4000 });
  await tv.locator(".piece.playing").first().waitFor({ state: "detached" });
  assert.equal(await tv.locator(".mode-list .piece img:visible").count(), 3);
  await tv.getByText("Utforska kategorierna").click();
  const counts = await tv.locator(".topics li span").allTextContents();
  assert.equal(counts.length, 24);
  assert.ok(counts.every(count => parseInt(count, 10) > 0));
  await tv.getByText("Behöver alla ladda ner appen?").click();
  await tv.locator(".faq details[open] p").waitFor();
  assert.deepEqual(http, [], "game info and the FAQ must work without API calls");
  assert.deepEqual(topicRequests, [], "Invitations, code entry and landing pages skip the topic pack");
  await tv.goto("/tv/" + code);
  await tv.locator(".sofa-invite img").evaluate(image => image.decode());
  const png = PNG.sync.read(await tv.screenshot());
  const link = decode(new Uint8ClampedArray(png.data), png.width, png.height)?.data;
  assert.equal(link, base + "/play/" + code, "TV QR must point to the guest URL");
  await cast(receiver, code);
  for (const display of displays) {
    const title = display.locator(".sofa-lobby .sofa-title small");
    assert.equal(await title.textContent(), "Soffquiz");
    assert.deepEqual(await title.evaluate(label => ["::before", "::after"].map(part =>
      getComputedStyle(label, part).content)), ["none", "none"], "No decorative lines beside the TV title");
  }
  const renamed = await host.move("participation", { play: true, name: "Alex" });
  assert.equal(renamed.you, "Alex");
  await tv.locator(".sofa-guests").getByText("Alex").waitFor();

  for (const [page, name] of guests) {
    if (page === otto) {
      await page.goto("/?lang=sv");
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
    const appLink = page.getByRole("link", { name: "Öppna i appen" });
    if (hosted) assert.equal(await appLink.getAttribute("href"), "whoswiser://play/" + code);
    else assert.equal(await appLink.count(), 0, "Never route local or reviewer rooms to the public app");
    if (page === mira) await shot(page, "join");
    await page.getByText("Hoppa in").click();
    await page.getByText("Välkommen, " + name + "!").waitFor();
    assert.equal(await appLink.count(), 0, "A joined player must keep their browser seat");
  }
  await Promise.all(displays.map((page) => page.getByText("3 i soffan").waitFor()));
  await mira.locator(".sofa-welcome .feature-heading > .piece canvas").waitFor();
  await checkPiecePoster(otto, "friends");
  const vote = async (page, category, count) => {
    await page.getByRole("button", { name: "Rösta på quizet" }).click();
    const option = page.getByRole("button", { name: category, exact: true });
    const original = await topicPoster(option);
    const topics = page.locator(".sofa-categories button");
    const ordered = await topics.evaluateAll(items => items.map(item => item.getAttribute("aria-label")));
    assert.equal(ordered[0], "Blandat");
    assert.deepEqual(ordered.slice(1), ordered.slice(1).sort((a, b) => a.localeCompare(b, "sv")));
    assert.ok(await topics.first().evaluate(item => {
      const icon = item.querySelector(".subject-icon").getBoundingClientRect();
      return icon.right < item.getBoundingClientRect().left + item.clientWidth / 2;
    }), "The mixed dice should be on the left like the other categories");
    const save = page.getByText("Spara min röst");
    await page.locator(".sofa-ballot").evaluate(dialog => Promise.all(dialog.getAnimations().map(anim => anim.finished)));
    const savedPosition = await save.boundingBox();
    await topics.last().scrollIntoViewIfNeeded();
    assert.deepEqual(await save.boundingBox(), savedPosition);
    await option.scrollIntoViewIfNeeded();
    if (page === mira) {
      await option.locator(".subject-icon[data-ready]").waitFor();
      const positions = await page.locator(".sofa-categories button").evaluateAll(rows =>
        rows.map(row => getComputedStyle(row.querySelector("[data-still]")).backgroundPosition));
      assert.equal(new Set(positions).size, positions.length, "Each ballot option has its own resting pose");
      const live = page.locator(".sofa-categories canvas[data-motion]");
      await page.locator(".sofa-categories button").last().scrollIntoViewIfNeeded();
      await option.scrollIntoViewIfNeeded();
      assert.equal(await live.count(), 0, "Opening and scrolling the ballot must leave every model at rest");
      const still = option.locator("[data-still]");
      await option.click();
      await live.waitFor();
      assert.equal(await still.isVisible(), false, "The active model hides its resting pose");
      const start = await live.evaluate(canvas => {
        window.ballotCanvas = canvas;
        return canvas.toDataURL();
      });
      await page.waitForFunction(first => window.ballotCanvas.toDataURL() !== first, start, { timeout: 1500 });
      await live.waitFor({ state: "detached" });
      assert.deepEqual(await topicPoster(option), original, "Finish on the same resting pose");
      await option.click();
      await option.locator("canvas[data-motion]").waitFor();
      assert.equal(await option.getAttribute("aria-pressed"), "false", "Removing a vote also plays its gesture");
      const other = page.getByRole("button", { name: "Musik", exact: true });
      await other.click();
      await other.locator("canvas[data-motion]").waitFor();
      await still.waitFor();
      assert.equal(await live.count(), 1);
      assert.ok(await live.evaluate(canvas => canvas === window.ballotCanvas), "A quick change reuses the same WebGL surface");
      await option.click();
      await option.locator("canvas[data-motion]").waitFor();
    } else {
      await option.click();
      assert.deepEqual(await topicPoster(option), original, "Reduced motion keeps the same poster");
      assert.equal(await page.locator(".sofa-categories canvas").count(), 0);
    }
    const field = page.getByLabel("Eget antal frågor");
    const presets = page.locator(".sofa-counts button");
    await presets.first().click();
    assert.equal(await field.inputValue(), "", "Choosing a preset leaves the custom amount blank");
    assert.equal(await presets.first().getAttribute("aria-pressed"), "true");
    await field.fill(String(count));
    assert.equal(await page.locator(".sofa-counts [aria-pressed=true]").count(), 0, "Editing a custom amount clears preset highlights");
    if (page === mira) {
      await page.locator(".sofa-vote-body").evaluate(body => { body.scrollTop = 0; });
      await shot(page, "vote");
    }
    await page.getByText("Spara min röst").click();
    await page.getByText("Ändra min röst").waitFor();
    return original;
  };
  const total = 7;
  await host.move("vote", { categories: ["Musik"], count: total });
  const mixedPoster = await vote(mira, "Blandat", 5);
  const musicPoster = await vote(otto, "Musik", total);
  await tv.getByText("7 frågor · 3 har röstat").waitFor();
  await receiver.getByText("7 frågor · 3 har röstat").waitFor();
  assert.deepEqual(await topicPoster(receiver.locator(".sofa-poll")), musicPoster);
  assert.deepEqual(await topicPoster(mira.locator(".sofa-voted")), mixedPoster);
  assert.equal(await receiver.locator(".sofa-poll canvas[data-motion]").count(), 0, "Remote votes do not animate TV lists");
  const qr = receiver.locator(".sofa-invite img");
  const qrPosition = await qr.boundingBox();
  assert.ok(qrPosition);
  await Promise.all([checkBackdrop(receiver, true), checkBackdrop(tv, false), checkBackdrop(mira, false)]);
  assert.deepEqual(await qr.boundingBox(), qrPosition, "The QR code must stay fixed while the TV light moves");
  assert.equal(await tv.locator(".sofa-poll strong").innerText(), "Musik");
  assert.match(await tv.locator(".sofa-poll").innerText(), /Musik\s+\(2\)/);
  await shot(mira, "voted");
  await shot(tv, "tv");
  await shot(receiver, "cast-lobby");
  await checkTV(tv);
  // Selecting a fixed set overrides voting on all connected screens. An
  // open ballot must also close and stay closed when the host reverts.
  await mira.getByText("Ändra min röst").click();
  await mira.locator(".sofa-ballot").waitFor();
  await host.move("quiz", { quizId: "2026", count: 13 });
  for (const screen of [mira, otto, ...displays]) {
    await screen.locator(".sofa-poll").getByText("Året 2026").waitFor();
    assert.match(await screen.locator(".sofa-poll").innerText(), /13 frågor/);
    assert.doesNotMatch(await screen.locator("main").innerText(), /rösta|din röst/i);
    assert.equal(await screen.locator(".sofa-ballot, footer .sofa-cta").count(), 0);
  }
  await shot(receiver, "cast-year");
  await shot(mira, "guest-year");
  for (const count of [1, 50]) {
    await host.move("quiz", { quizId: "2026", count });
    for (const screen of [mira, otto, ...displays]) {
      await screen.locator(".sofa-poll").getByText(count === 1 ? /1 fråga ·/ : /50 frågor ·/).waitFor();
    }
  }
  await host.move("quiz", { quizId: null });
  for (const display of displays) await display.getByText("7 frågor · 3 har röstat").waitFor();
  await mira.getByText("Ändra min röst").waitFor();
  assert.equal(await mira.locator(".sofa-ballot").count(), 0);
  if (hosted) {
    for (const display of displays) {
      assert.ok(await display.locator(".sofa-invite p b").evaluate((el) =>
        el.clientHeight <= parseFloat(getComputedStyle(el).lineHeight) + 1), "Guest URL should fit on one TV line");
    }
  }
  const setupRequests = http.length;
  assert.deepEqual([...topicRequests].sort(), ["Cast", "Mira"], "Only animated rooms prefetch topics in the lobby");
  const setupHostRequests = nativeTraffic.POST;
  if (idle) {
    const sent = () => Object.values(traffic).reduce((sum, role) => sum + role.sent, 0);
    const before = sent();
    const beforeFrames = await receiver.locator(".sofa-aurora").evaluate(v => v.getVideoPlaybackQuality().totalVideoFrames);
    await sleep(idle);
    console.log(`Lobby idle for ${idle}ms. API requests: ${http.length - setupRequests}, WS sent: ${sent() - before}.`);
    assert.equal(http.length, setupRequests, "An idle lobby should make no HTTP requests");
    assert.equal(nativeTraffic.POST, setupHostRequests);
    assert.equal(sent(), before, "An idle lobby should send no WebSocket messages");
    if (idle >= 1000 && idle < 290_000) {
      const frames = await receiver.locator(".sofa-aurora").evaluate(v => v.getVideoPlaybackQuality().totalVideoFrames);
      assert.ok(frames > beforeFrames, "The TV background should keep playing with no room traffic");
      assert.equal(await receiver.evaluate(() => window.locks), 1);
    }
  }
  const started = Date.now();
  let current = await host.next();
  for (let index = 0; index < total; index++) {
    await waitForAll('.sofa-stage[data-phase="question"][data-started="true"]');
    const questions = await Promise.all(all.map((page) => page.locator(".sofa-stage h1").textContent()));
    assert.equal(current.phase, "question");
    assert.equal(current.index, index);
    assert.equal(current.question.total, total);
    assert.equal(current.question.category, "Musik");
    assert.ok(questions.every(q => q === current.question.question), "Every screen must match the host question");
    await checkCategory("Musik");
    assert.equal(current.question.startsAt - current.serverNow, 650);
    assert.equal(current.question.timeLimitMs, 20_000);
    const headings = await Promise.all(displays.map(page => page.locator(".sofa-topic").elementHandle()));
    for (const page of all) {
      assert.equal(await page.locator(".sofa-topic").getAttribute("aria-label"), current.question.topic);
      assert.equal(await page.locator(".sofa-count .sofa-sr-only").textContent(), `Fråga ${index + 1} av ${current.question.total}`);
      assert.equal(await page.locator(".sofa-count span[aria-hidden]").textContent(), `${index + 1} / ${current.question.total}`);
      assert.equal(await page.locator(".sofa-track, .sofa-lamps").count(), 0);
      assert.equal(await page.locator(".sofa-timer circle[pathLength]").count(), 1);
      assert.ok(parseInt(await page.locator(".sofa-seconds").innerText()) <= 20, "Intro can't add a 21st second");
    }
    if (index === 0) {
      await Promise.all([receiver, mira].map(page => page.locator(".sofa-heading .subject-icon canvas").waitFor()));
      for (const page of [tv, otto]) {
        assert.deepEqual(await topicPoster(page.locator(".sofa-heading")), musicPoster);
      }
      await receiver.evaluate(() => { window.topicCanvas = document.querySelector(".sofa-heading canvas"); });
      assert.ok(await mira.evaluate(() => window.ballotCanvas === document.querySelector(".sofa-heading canvas")),
        "Reuse the guest's ballot canvas in the question heading");
      await Promise.all(all.map(checkType));
      await Promise.all([checkBackdrop(receiver, true), checkBackdrop(tv, false)]);
      await shot(mira, "phone");
      await Promise.all(all.map(checkHeading));
      await shot(tv, "tv-question");
      await shot(receiver, "cast-question");
      await checkTV(tv);
    }
    assert.ok(await receiver.evaluate(() => window.topicCanvas === document.querySelector(".sofa-heading canvas")),
      "Keep a single category canvas on Cast across all questions");
    const pick = index % 4;
    assert.equal(await mira.locator(".sofa-answer-note").count(), 0);
    await mira.locator(".sofa-option").nth(pick).tap();
    await mira.locator(".sofa-option.chosen").waitFor();
    const timing = await mira.evaluate(() => window.answerTiming);
    assert.ok(timing.locked && timing.local <= timing.verdict, "The local lock must precede the verdict");
    assert.ok(timing.pressed, "Highlight only the selected letter while awaiting the private verdict");
    assert.equal(timing.badge, "rgb(118, 52, 166)", "The selected letter should be plum immediately");
    assert.equal(timing.transition, "transform", "Answer colours should never fade in");
    assert.match(timing.animation, /^answer-(hit|miss)$/);
    assert.equal(timing.delay, "0s", "Start feedback as soon as the server confirms the choice");
    timings.push(timing);
    assert.equal(await mira.locator(".sofa-category").innerText(), "Musik");
    const privateOutcome = await mira.locator(".sofa-status").innerText();
    assert.ok(["Rätt! +1 poäng", "Fel svar"].includes(privateOutcome));
    await mira.locator(".sofa-fact").waitFor();
    const savedTime = responseTimes.Mira;
    await checkResponseTime(mira, savedTime);
    assert.equal(await mira.locator(".sofa-picks").count(), 0, "A private verdict cannot reveal other players' choices");
    await Promise.all(displays.map((page) => page.getByText("1 av 3 har svarat").waitFor()));
    for (const page of [...displays, otto]) {
      assert.equal(await page.locator(".sofa-option.right, .sofa-option.wrong").count(), 0, "Other screens cannot see Mira's verdict");
      assert.equal(await page.locator(".sofa-answer-note, .sofa-fact, .sofa-picks").count(), 0);
    }
    if (index === 0) {
      await mira.reload();
      await mira.locator(".sofa-option.chosen").waitFor();
      assert.equal(await mira.locator(".sofa-option:enabled").count(), 0, "Reload must keep answers locked");
      assert.ok(await mira.locator(".sofa-option").nth(pick).evaluate((el) => el.classList.contains("chosen")));
      assert.equal(await mira.locator(".sofa-status").innerText(), privateOutcome);
      await checkResponseTime(mira, savedTime);
    }
    const hostPick = (pick + 2) % 4;
    const own = await host.move("answer", { index, choice: hostPick });
    assert.equal(own.choice, hostPick);
    assert.ok(own.details);
    assert.ok(Number.isInteger(own.yourElapsedMs) && own.yourElapsedMs >= 0);
    if (own.details.explanation?.trim()) {
      assert.equal(await mira.locator(".sofa-question .sofa-explanation").textContent(), own.details.explanation.trim());
      assert.equal(await mira.locator(".sofa-fact p").count(), 0, "The explanation belongs in the card only");
    }
    assert.equal(own.correctChoice, null);
    assert.ok(own.players.every(p => p.choice === undefined), "Private host verdict cannot reveal guests' answers");
    await tv.getByText("2 av 3 har svarat").waitFor();
    assert.equal(await tv.locator(".sofa-fact, .sofa-picks").count(), 0);
    await otto.locator(".sofa-option").nth((pick + 1) % 4).tap();
    await waitForAll('.sofa-stage[data-phase="reveal"]');
    await checkResponseTime(mira, savedTime);
    await checkResponseTime(otto, responseTimes.Otto);
    await checkCategory("Musik");
    for (const heading of headings) {
      assert.ok(await heading.evaluate(el => el === document.querySelector(".sofa-topic")), "Reveal should keep the same heading");
      await heading.dispose();
    }
    const correct = await Promise.all(all.map((page) => page.locator(".sofa-option").evaluateAll(
      (options) => options.findIndex((option) => option.classList.contains("right")),
    )));
    assert.ok(correct[0] >= 0 && correct.every((i) => i === correct[0]), "Inconsistent reveal");
    assert.equal(privateOutcome, pick === correct[0] ? "Rätt! +1 poäng" : "Fel svar");
    assert.equal(own.yourAnswerCorrect, hostPick === correct[0]);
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
      await shot(receiver, "cast-reveal");
      await shot(mira, "phone-reveal");
      assert.ok(await receiver.evaluate(() => window.effects > 0));
      await checkTV(tv);
      await stressTV(receiver);
    }
    current = await host.next();
  }
  assert.equal(current.phase, "finished");
  assert.deepEqual(Object.fromEntries(current.players.map(p => [p.name, p.score])), scores);
  await waitForAll(".sofa-board");
  await checkBackdrop(receiver, false);
  assert.equal(await receiver.evaluate(() => window.locks), 0);
  assert.equal(await receiver.locator(".sofa-aurora").evaluate((video) => video.paused), true);
  assert.equal(await receiver.evaluate(() => window.saver.at(-1)), 1);
  for (const page of all) {
    // The scoreboard can mount before the still trophy has decoded on reduced-motion displays.
    await page.locator(".sofa-finale .piece img").evaluate(image => image.decode());
    const result = await page.locator(".sofa-board li").evaluateAll((rows) =>
      Object.fromEntries(rows.map((row) => [row.querySelector("span").innerText, parseInt(row.querySelector("strong").innerText, 10)])),
    );
    assert.deepEqual(result, scores, "Final scores must reflect all reveals");
  }
  await shot(tv, "results");
  await shot(otto, "result-phone");
  const median = key => timings.map(sample => sample[key]).sort((a, b) => a - b)[Math.floor(timings.length / 2)];
  console.log(`Median click-to-DOM update over ${total} answers: local lock ${median("local").toFixed(1)} ms, verdict ${median("verdict").toFixed(1)} ms.`);
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`${total} questions in ${seconds}s. Browser HTTP requests after lobby: ${http.length - setupRequests}.`);
  assert.equal(http.length, setupRequests);
  assert.equal(nativeTraffic.POST - setupHostRequests, 2 * total + 1, "Only start, answer and advance should use host HTTP");
  const beforeMute = await receiver.evaluate((code) => {
    window.onRoom.handler({ data: { code, sound: false } });
    window.onRoom.handler({ data: { code } });
    return window.effects;
  }, code);
  await host.move("rematch");
  for (const [page, name] of guests) await page.getByText("Välkommen, " + name + "!").waitFor();
  for (const page of displays) {
    assert.equal(await page.locator(".sofa-invite strong").innerText(), code);
    assert.equal(await page.locator(".sofa-guests span").count(), 3);
    await page.getByText("10 frågor · 0 har röstat").waitFor();
  }
  assert.equal(await receiver.evaluate(() => window.locks), 1);
  const click = (page, name) => page.getByRole("button", { name, exact: true }).click();
  const confirm = (page, name) => click(page.getByRole("dialog"), name);
  await vote(otto, "Kungligheter och makthavare", 2);
  await tv.getByText("2 frågor · 1 har röstat").waitFor();
  await host.next();
  await waitForAll('.sofa-stage[data-phase="question"][data-started="true"]');
  await checkCategory("Kungligheter och makthavare");
  assert.equal(topicRequests.filter(role => role === "Cast").length, 1, "Topic changes and rematches use the same archive");
  await checkTV(receiver);
  await shot(otto, "long-category");
  await shot(receiver, "long-category-tv");
  await Promise.all([otto, receiver].map(checkHeading));
  assert.equal(await mira.getByRole("button", { name: "Avbryt quiz" }).count(), 0);
  await mira.locator(".sofa-option").first().tap();
  await mira.locator(".sofa-option.chosen").waitFor();
  await host.move("cancel");
  for (const [page, name] of guests) {
    await page.getByText("Välkommen, " + name + "!").waitFor();
    await page.getByText("Värden avbröt quizet. Du är kvar i rummet.").waitFor();
  }
  for (const page of displays) {
    await page.getByText("10 frågor · 0 har röstat").waitFor();
    assert.equal(await page.locator(".sofa-invite strong").innerText(), code);
    assert.equal(await page.locator(".sofa-guests span").count(), 3);
  }
  assert.equal(await receiver.evaluate(() => window.locks), 1);
  await vote(otto, "Blandat", 1);
  await tv.getByText("1 fråga · 1 har röstat").waitFor();
  await host.next();
  await waitForAll('.sofa-stage[data-phase="question"][data-started="true"]');
  const mixed = await checkCategory();
  assert.equal(await receiver.evaluate(() => window.effects), beforeMute, "Muted Cast should stay quiet");
  await stopCast(receiver, code);
  assert.deepEqual(backdropRequests, ["Cast"], "Only one download, none on phones or reduced-motion TVs");
  all.splice(all.indexOf(receiver), 1);
  await host.move("answer", { index: 0, choice: 0 });
  for (const page of [mira, otto]) await page.locator(".sofa-option").first().tap();
  await waitForAll('.sofa-stage[data-phase="reveal"]');
  await checkCategory(mixed);
  const grouped = await tv.locator(".sofa-option").first().locator(".sofa-pick").allTextContents();
  assert.deepEqual(grouped.sort(), ["Alex", "Mira", "Otto"]);
  assert.equal(await mira.locator(".sofa-option .sofa-pick[data-self=true]").innerText(), "Mira (du)");
  await shot(tv, "grouped-tv");
  await shot(mira, "grouped-phone");
  assert.equal(await tv.locator(".sofa-option .sofa-picks").count(), 1);
  await host.next();
  await waitForAll(".sofa-board");
  assert.equal(await receiver.evaluate(() => window.locks), 0);
  console.log("Cast stopped during the rematch. The host and guests finished the same game.");
  assert.ok((await tv.locator(".sofa-board").innerText()).includes("Alex"));
  await checkDisconnectTimeout(receiver);
  assert.deepEqual(failures, []);
  assert.deepEqual(http, [], "Unexpected room polling or browser HTTP move");
  assert.ok(sockets.every((path) => path === "/api/rooms/" + code + "/ws"));
  for (const [role, meter] of Object.entries(traffic)) {
    assert.equal(meter.WS, role === "Mira" ? 2 : 1, role + " unexpected room connection count");
    assert.ok(meter.received >= total * 2 + 2, role + " missing live updates");
  }

  await host.move("rematch");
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
  await host.next();
  await waitForAll('.sofa-stage[data-phase="question"][data-started="true"]');
  await host.move("answer", { index: 0, choice: 0 });
  await mira.locator(".sofa-option").first().tap();
  await tv.getByText("2 av 3 har svarat").waitFor();
  const remaining = await host.move("kick", { name: "Otto" });
  assert.equal(remaining.phase, "reveal");
  assert.deepEqual(remaining.players.map(p => p.name).sort(), ["Alex", "Mira"]);
  await otto.getByText("Värden tog bort dig från quizet.").waitFor();
  for (const page of [mira, tv]) {
    await page.locator('.sofa-stage[data-phase="reveal"]').waitFor();
    assert.ok(!(await page.locator(".sofa-guests").innerText()).includes("Otto"));
  }
  await host.move("cancel");
  await tv.getByText("2 i soffan").waitFor();
  await otto.goto(link);
  await otto.getByText("Värden tog bort dig från quizet.").waitFor();
  assert.deepEqual(http, ["Mira POST /api/rooms/" + code + "/leave"]);
  assert.deepEqual(failures, []);
  console.log("Category, cancel, leave, rejoin and host removal checks passed.");
  await Promise.all(all.map(page => page.context().close()));
}

if (output) await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" }),
  args: ["--autoplay-policy=no-user-gesture-required"],
});
const client = await request.newContext({ baseURL: base });
try {
  const account = await browser.newPage({ locale: "sv-SE", viewport: { width: 320, height: 640 } });
  await account.goto(base + "/account/delete?lang=sv#state=invalid&code=invalid");
  await account.getByRole("heading", { name: "Radera ditt konto" }).waitFor({ timeout: 8000 });
  assert.match(await account.getByRole("alert").innerText(), /samma flik/);
  assert.equal(new URL(account.url()).hash, "");
  assert.equal(await account.locator(".deletion-confirm").count(), 0);
  assert.equal(await account.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await account.goto(base + "/regler");
  await account.getByRole("heading", { name: "Regler för vänner och chatt" }).waitFor({ timeout: 8000 });
  await account.evaluate(() => document.fonts.ready);
  for (const width of [320, 1280]) {
    await account.setViewportSize({ width, height: 800 });
    assert.equal(await account.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await shot(account, "rules-" + width);
  }
  await account.getByRole("link", { name: "Få hjälp" }).click();
  assert.equal(new URL(account.url()).hash, "#anmal");
  await account.close();
  await play(browser, client);
  if (["127.0.0.1", "localhost", "[::1]"].includes(new URL(base).hostname)) await checkTVReveal(browser);
} finally {
  traffic["Native HTTP + gate checks"] = nativeTraffic;
  const total = { GET: 0, POST: 0, WS: 0, sent: 0, received: 0 };
  for (const role of Object.values(traffic)) {
    for (const key of Object.keys(total)) total[key] += role[key];
  }
  console.table({ ...traffic, Total: total });
  await Promise.all([client.dispose(), browser.close()]);
}
