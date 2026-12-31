import { env, exports } from "cloudflare:workers";
import { evictDurableObject } from "cloudflare:test";
import { expect, it } from "vitest";
import { RoomViewSchema, TOPIC_INTRO_MS, mapPoint, type RoomView } from "@whoswiser/shared";
import { Player } from "./client";
import { drawMaps } from "../src/map-questions";
import sweden from "../src/map-sweden.json";
import world from "../src/map-world.json";

const places = [...sweden, ...world];

it("offers forty ten-question games with two fresh Swedish and two fresh world maps each", () => {
  for (const language of ["sv", "en"] as const) {
    const history: string[] = [];
    for (let game = 0; game < 40; game++) {
      const draw = drawMaps(language, history, 4);
      expect(draw.filter(q => q.map!.region === "se")).toHaveLength(2);
      expect(draw.filter(q => q.map!.region === "world")).toHaveLength(2);
      for (const q of draw) {
        const place = places.find(p => p.source === q.map!.key)!;
        expect(q.question).toBe(place[language].question);
        expect(q.details?.explanation).toBe(place[language].fact);
        history.push(q.map!.key);
      }
    }
    expect(new Set(history).size).toBe(160);
  }
});

it("has a full bilingual rotation of distinct, sourced landmarks", () => {
  const sources = new Set(places.map(p => p.source));
  expect(sources.size).toBe(places.length);
  expect(new Set(places.map(p => p.lat + "," + p.lon)).size).toBe(places.length);
  for (const language of ["sv", "en"] as const) {
    expect(new Set(places.map(p => p[language].question)).size).toBe(places.length);
    expect(new Set(places.map(p => p[language].name)).size).toBe(places.length);
  }
  const history: string[] = [];
  while (history.length < places.length) {
    const draw = drawMaps("sv", history, 5);
    expect(new Set(draw.map(q => q.map!.key)).size).toBe(5);
    for (const q of draw.slice(0, places.length - history.length)) {
      expect(q.map!.key).toMatch(/^https:\/\/(sv|en)\.wikipedia\.org\//);
      expect(sources.delete(q.map!.key)).toBe(true);
      expect(q.map!.x).toBeGreaterThan(0);
      expect(q.map!.y).toBeGreaterThan(0);
      expect(q.map!.x).toBeLessThan(1);
      expect(q.map!.y).toBeLessThan(1);
      expect(q.translation!.question).not.toBe(q.question);
      history.push(q.map!.key);
    }
  }
});

it("keeps locked locations private on reconnect and reveals ranked distances in both languages", async () => {
  const host = await Player.guest("Alma");
  const { code } = await host.call<RoomView>("POST", "/rooms", { play: true });
  const path = "/rooms/" + code;
  const post = (action: string, data = {}) => host.call<RoomView>("POST", path + action, { game: 1, ...data });
  const guest = async (action = "", body?: unknown, ticket = "a") =>
    exports.default.fetch("http://test/api" + path + action, {
      method: body ? "POST" : "GET",
      headers: { "X-Room-Ticket": ticket.repeat(64), "X-Question-Language": "en" },
      body: JSON.stringify(body),
    });
  await guest("/join", { name: "Old" }, "b");
  expect((await host.call<RoomView>("GET", path)).mapAvailable).toBe(false);
  expect((await host.raw("POST", path + "/maps", { enabled: true, game: 1 })).ok).toBe(false);
  await guest("/leave", { game: 1 }, "b");
  expect((await post("/maps", { enabled: true })).maps).toBe(true);
  expect((await post("/maps", { enabled: false })).maps).toBeFalsy();
  expect((await post("/maps", { enabled: true })).maps).toBe(true);
  expect((await guest("/join", { name: "Old" }, "c")).ok).toBe(false);
  expect((await guest("/join", { name: "Alex", mapSupport: true })).ok).toBe(true);
  await post("/vote", { categories: [], count: 1 });
  const first = RoomViewSchema.parse(await post("/next", { index: -1 }));
  expect(first.question).toMatchObject({ timeLimitMs: 30000, options: [] });
  const item = places.find(p => p.sv.question === first.question!.question)!;
  const point = mapPoint(item.lat, item.lon);
  const submission = { game: 1, index: 0, ...point };
  const en = RoomViewSchema.parse(await (await guest()).json());
  expect(en.question!.question).toBe(item.en.question);
  expect(en.map).not.toHaveProperty("target");
  expect(en).not.toHaveProperty("details");
  await new Promise(resolve => setTimeout(resolve, TOPIC_INTRO_MS + 10));
  expect((await guest("/answer", { game: 1, index: 0, choice: 0 })).ok).toBe(false);
  expect((await guest("/pin", { ...submission, x: -0.01 })).ok).toBe(false);
  expect((await guest("/pin", submission)).ok).toBe(true);
  await evictDurableObject(env.ROOM.get(env.ROOM.idFromName(code)));
  const locked = RoomViewSchema.parse(await (await guest()).json());
  expect(locked).toMatchObject({ phase: "question", choice: 0, map: { pin: point }, yourAnswerCorrect: null });
  expect(locked).not.toHaveProperty("details");
  expect((await guest("/pin", submission)).ok).toBe(true);
  expect((await guest("/pin", { ...submission, x: .01 })).ok).toBe(false);
  const tv = await (await exports.default.fetch("http://test/api" + path)).json<RoomView>();
  expect(tv.map).toEqual({ radiusKm: en.map!.radiusKm, region: en.map!.region });
  expect(tv.players.every(p => p.score === 0)).toBe(true);
  const final = RoomViewSchema.parse(await post("/pin", { index: 0, x: 0, y: 0 }));
  expect(final).toMatchObject({ phase: "reveal", yourAnswerCorrect: false, correctChoice: null });
  expect(final.map!.guesses![0]).toMatchObject({ name: "Alex", km: 0, correct: true });
  expect(final.map!.target!.name).toBe(item.sv.name);
  expect(final.players[0]).toMatchObject({ name: "Alex", score: 1 });
  expect(await (await guest()).json()).toMatchObject({ map: { target: { name: item.en.name } },
    yourAnswerCorrect: true, details: { explanation: item.en.fact } });
  const user = env.USER.get(env.USER.idFromName(host.id));
  expect((await user.roomHistory()).mapSeen).toEqual([item.source]);
});

it("records displayed questions only and reuses the host history after a new room", async () => {
  const host = await Player.guest("Liv");
  const user = env.USER.get(env.USER.idFromName(host.id));
  for (let i = 1; i <= 3; i++) {
    const { code } = await host.call<RoomView>("POST", "/rooms", { play: true });
    const path = "/rooms/" + code;
    await host.call("POST", path + "/next", { game: 1, index: -1 });
    await host.call("POST", path + "/cancel", { game: 1 });
    await expect.poll(async () => (await user.roomHistory()).seen.length).toBe(i);
  }
  await user.erase(host.id);
  expect((await user.roomHistory()).seen).toEqual([]);
});
