import { env, exports } from "cloudflare:workers";
import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { expect, it } from "vitest";
import {
  newPoolRun, POOL_SET_SIZE, ProgressSchema, type AnswerResult, type DuelView, type PoolResult, type QuestionView,
} from "@whoswiser/shared";
import { catalog, resumable } from "../src/catalog";
import { retired } from "@whoswiser/shared/pools";
import { canRevealDaily, stockholmDate } from "../src/daily";
import { directoryStub, setStub, userStub } from "../src/env";
import { Player } from "./client";

async function home(player: Player) {
  return ProgressSchema.parse(await player.call("GET", "/progress"));
}

async function answer(player: Player, id: string) {
  const path = `/pool/sets/${id}`;
  const q = await player.call<QuestionView>("POST", path + "/reveal");
  return player.call<AnswerResult>("POST", path + "/answer", { round: 0, index: q.index, choice: 1 });
}

it("rolls the challenge over at Stockholm midnight and lets a current game cross it briefly", () => {
  for (const [instant, today, tomorrow] of [
    ["2026-03-29T22:00:00Z", "2026-03-29", "2026-03-30"],
    ["2026-10-25T23:00:00Z", "2026-10-25", "2026-10-26"],
    ["2026-12-31T23:00:00Z", "2026-12-31", "2027-01-01"],
  ] as const) {
    const time = Date.parse(instant);
    expect(stockholmDate(time - 1)).toBe(today);
    expect(stockholmDate(time)).toBe(tomorrow);
    expect(canRevealDaily("daily-" + today, false, time)).toBe(false);
    expect(canRevealDaily("daily-" + today, true, time)).toBe(true);
    expect(canRevealDaily("daily-" + today, true, time + 30 * 60_000)).toBe(false);
  }
});

it("shares a private daily draw, keeps progress after eviction and ranks one entry per player", async () => {
  expect((await exports.default.fetch("http://test/api/progress")).status).toBe(401);
  const [a, b] = await Promise.all([Player.guest("Eli"), Player.signUp("Alva")]);
  const start = await home(a);
  expect(start).toMatchObject({
    answered: 0, correct: 0, resume: null, best: null, rivals: [],
    daily: { completed: false, ticket: { answered: 0, questionCount: POOL_SET_SIZE, category: null } },
  });
  expect((await home(b)).daily).toEqual(start.daily);
  const id = start.daily.ticket.setId;
  expect(id).toBe("daily-" + start.daily.date);
  const path = `/pool/sets/${id}`;
  expect((await a.raw("POST", "/pool/sets/daily-2099-12-31/reveal")).status).toBe(404);
  expect((await a.raw("POST", path + "/answer", { round: 0, index: 0, choice: 3 })).status).toBe(404);
  const first = await a.call<QuestionView>("POST", path + "/reveal");
  await evictDurableObject(setStub(env, id));
  const other = await b.call<QuestionView>("POST", path + "/reveal");
  expect(other.question).toBe(first.question);
  expect(await a.call("POST", path + "/reveal")).toMatchObject({ startsAt: first.startsAt, options: first.options });
  const one = await answer(a, id);
  expect(await a.call("POST", path + "/answer", { round: 0, index: 0, choice: 2 })).toEqual(one);
  expect(await home(a)).toMatchObject({ answered: 1, correct: +one.correct, resume: null, daily: { ticket: { answered: 1 } } });
  expect((await home(b)).daily.completed).toBe(false);
  for (let i = 1; i < POOL_SET_SIZE; i++) await answer(a, id);
  const result = await a.call<PoolResult>("GET", path + "/result");
  expect(result).toMatchObject({ setId: id, players: 1, rank: 1 });
  expect((await a.raw("POST", path + "/reveal")).status).toBe(409);
  expect(await home(a)).toMatchObject({
    best: { setId: id, score: result.score, timeMs: result.timeMs }, answered: POOL_SET_SIZE, correct: result.score,
    daily: { completed: true, ticket: { answered: POOL_SET_SIZE } },
  });
  expect(await a.call("GET", "/pool")).toMatchObject({ mixed: { setsPlayed: 0 } });
  await userStub(env, a.id).erase(a.id);
  expect(await userStub(env, a.id).progress("sv")).toBeNull();
});

it("resumes the most recently played category and skips quarantined sets", async () => {
  const a = await Player.guest("Nina");
  const mixed = catalog.mixed[0]!;
  const topic = catalog.categories.get("Djur")![0]!;
  await answer(a, mixed.id);
  await answer(a, topic.id);
  expect((await home(a)).resume).toMatchObject({ setId: topic.id, category: "Djur", answered: 1 });
  await answer(a, mixed.id);
  expect((await home(a)).resume).toMatchObject({ setId: mixed.id, category: null, answered: 2 });
  const id = mixed.questionIds.find(q => !topic.questionIds.includes(q))!;
  const directory = directoryStub(env);
  await directory.setQuarantined(id, true);
  try {
    expect((await home(a)).resume?.setId).toBe(topic.id);
  } finally {
    await directory.setQuarantined(id, false);
  }
});

it("keeps the highest score then quickest time and recovers old records from real results", async () => {
  const a = await Player.guest("Sanna");
  const set = catalog.mixed[0]!;
  for (let i = 0; i < POOL_SET_SIZE; i++) await answer(a, set.id);
  const result = await a.call<PoolResult>("GET", `/pool/sets/${set.id}/result`);
  const user = userStub(env, a.id);
  await runInDurableObject(user, (_, ctx) => {
    ctx.storage.sql.exec("UPDATE pool_played SET score = NULL, time_ms = NULL");
  });
  expect((await home(a)).best).toMatchObject({ setId: set.id, score: result.score, timeMs: result.timeMs });
  const topic = catalog.categories.get("Djur")![0]!;
  await user.finishPoolSet(catalog.mixed[1]!.id, [], { score: 10, timeMs: 2000 });
  await user.finishPoolSet(topic.id, [], { score: 10, timeMs: 1000 });
  await user.finishPoolSet(catalog.mixed[2]!.id, [], { score: 9, timeMs: 800 });
  expect((await home(a)).best).toMatchObject({ setId: topic.id, score: 10, timeMs: 1000, category: "Djur" });
});

it("counts each finished duel once from the player's seat, even beyond the home list", async () => {
  const a = await Player.signUp("Sam");
  const b = await Player.signUp("Sam");
  const duel = await a.call<DuelView>("POST", "/duels");
  await b.call("POST", `/invites/${duel.code}/join`);
  const active = await a.call<DuelView>("GET", `/duels/${duel.id}`);
  expect((await home(a)).rivals).toEqual([]);
  const user = userStub(env, a.id);
  const ended = { ...active, status: "finished", action: "done" } as const;
  await user.putDuel({ ...ended, winner: 0 });
  await user.putDuel({ ...ended, winner: 0, rematchId: "next" });
  await user.putDuel({ ...ended, players: [...ended.players].reverse(), you: 1, winner: 0, id: "next" });
  await user.putDuel({ ...ended, winner: "draw", id: "tie" });
  for (let i = 0; i < 61; i++) await user.putDuel({ ...active, id: String(i), updatedAt: active.updatedAt + 1 });
  expect((await home(a)).rivals).toEqual([{ id: b.id, wins: 1, draws: 1, losses: 1 }]);
  await user.forgetDuel("next");
  expect((await home(a)).rivals[0]?.losses).toBe(0);
});

it("finishes a pre-upgrade Swedish run without opening its retired ticket to new players", async () => {
  const active = await Player.guest("Bea");
  const set = retired.find(s => resumable(s.id, "sv"))!;
  const path = "/pool/sets/" + set.id + "/reveal";
  expect((await active.raw("POST", path)).status).toBe(404);
  await runInDurableObject(setStub(env, set.id), (_, ctx) => {
    ctx.storage.sql.exec("INSERT INTO runs (user_id, run) VALUES (?, ?)", active.id, JSON.stringify(newPoolRun(set, active.id)));
  });
  const user = userStub(env, active.id);
  await user.startPoolSet(set.id);
  expect((await home(active)).resume?.setId).toBe(set.id);
  expect((await user.progress("en"))?.resume).toBeNull();
  expect((await active.raw("POST", path)).status).toBe(200);
  expect(catalog.byId.has(set.id)).toBe(false);
});
