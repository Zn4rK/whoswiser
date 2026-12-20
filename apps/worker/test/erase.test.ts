import { env } from "cloudflare:workers";
import { evictDurableObject, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { poolSets, type AnswerResult, type DuelView, type PoolResult, type QuestionView, type RoomView } from "@whoswiser/shared";
import { bankSv } from "@whoswiser/shared/bank";
import { expect, it } from "vitest";
import { directoryStub, duelStub, ladderStub, roomStub, setStub, statsStub, userStub } from "../src/env";
import { Player } from "./client";

async function drain(userId: string) {
  const stub = userStub(env, userId);
  let batches = 0;
  while (await runDurableObjectAlarm(stub)) {
    expect(++batches).toBeLessThan(5);
  }
  await runInDurableObject(stub, (_, ctx) => {
    expect(ctx.storage.sql.exec("SELECT * FROM erase_queue").toArray()).toEqual([]);
  });
  return batches;
}

it("invalidates the profile immediately and resumes cleaning shared matches and hosted rooms after eviction", async () => {
  const anna = await Player.signUp("Anna");
  const bo = await Player.signUp("Bo");
  const duel = await anna.call<DuelView>("POST", "/duels");
  await bo.call("POST", `/invites/${duel.code}/join`);
  const rematch = await bo.call<DuelView>("POST", `/duels/${duel.id}/rematch`);
  const other = await bo.call<DuelView>("POST", "/duels");
  const room = await anna.call<RoomView>("POST", "/rooms", { play: true });
  const otherRoom = await bo.call<RoomView>("POST", "/rooms");
  const user = userStub(env, anna.id);
  // Simulate an old room code since reused by another host, and exceed one alarm batch.
  await user.trackRoom(otherRoom.code);
  const open = [];
  for (let i = 0; i < 6; i++) open.push(await anna.call<DuelView>("POST", "/duels"));

  await user.erase(anna.id);
  await user.erase(anna.id);
  expect(await user.profile()).toBeNull();
  expect(await user.listDuels()).toEqual([]);
  expect(await user.trackRoom(room.code)).toBe(false);
  expect(await duelStub(env, duel.id).rematch(bo.id)).toMatchObject({ ok: false, code: "not_found" });
  expect((await bo.raw("GET", `/invites/${open[0]!.code}`)).status).toBe(404);
  expect((await bo.raw("POST", `/invites/${open[0]!.code}/join`)).status).toBe(404);
  await evictDurableObject(user);
  expect(await drain(anna.id)).toBeGreaterThan(1);
  for (const match of [duel, rematch, ...open]) {
    expect(await directoryStub(env).lookup(match.code)).toBeNull();
    expect(await duelStub(env, match.id).invite(bo.id)).toMatchObject({ ok: false, code: "not_found" });
  }
  expect(await userStub(env, bo.id).listDuels()).toEqual([other]);
  expect(await roomStub(env, room.code).view()).toMatchObject({ ok: false, code: "not_found" });
  expect(await roomStub(env, otherRoom.code).view()).toMatchObject({ ok: true });
});

it("removes finished and unfinished runs, private notes and rankings while preserving other players' data", async () => {
  const anna = await Player.signUp("Anna");
  const bo = await Player.signUp("Bo");
  const sets = poolSets(bankSv);
  const set = sets.at(-3)!;
  const partial = sets.at(-4)!;
  const questionId = set.questionIds[0]!;
  const marks: number[] = [];
  for (const player of [anna, bo]) {
    for (let i = 0; i < set.questionIds.length; i++) {
      const { index } = await player.call<QuestionView>("POST", `/pool/sets/${set.id}/reveal`);
      const result = await player.call<AnswerResult>("POST", `/pool/sets/${set.id}/answer`, { round: 0, index, choice: 0 });
      if (player === bo) marks.push(Number(result.correct));
    }
    await player.call("POST", "/reports", { questionId, reason: "typo", note: "Samma text" });
  }
  await anna.call("POST", `/pool/sets/${partial.id}/reveal`);
  const user = userStub(env, anna.id);
  await user.erase(anna.id);
  await user.addSeen([questionId]);
  await user.finishPoolSet(set.id, [questionId]);
  await drain(anna.id);
  await runInDurableObject(user, (_, ctx) => {
    for (const table of ["answers", "reports", "seen", "skills", "pool_started", "pool_played"]) {
      expect(ctx.storage.sql.exec(`SELECT * FROM ${table}`).toArray()).toEqual([]);
    }
  });
  await runInDurableObject(ladderStub(env), (_, ctx) => {
    const ranked = (id: string) => ctx.storage.sql.exec("SELECT 1 FROM skills WHERE user_id = ?", id).toArray().length;
    expect(ranked(anna.id)).toBe(0);
    expect(ranked(bo.id)).toBeGreaterThan(0);
  });
  await runInDurableObject(statsStub(env, questionId), (_, ctx) => {
    expect(ctx.storage.sql.exec("SELECT user_id FROM report_notes WHERE question_id = ?", questionId).toArray()).toEqual([{ user_id: bo.id }]);
  });
  for (const { id } of [set, partial]) {
    await runInDurableObject(setStub(env, id), (_, ctx) => {
      expect(ctx.storage.sql.exec("SELECT 1 FROM runs WHERE user_id = ?", anna.id).toArray()).toEqual([]);
    });
  }
  await setStub(env, set.id).erase(anna.id); // A retried job must not subtract the score twice.
  const result = await bo.call<PoolResult>("GET", `/pool/sets/${set.id}/result`);
  expect(result).toMatchObject({ players: 1, rank: 1 });
  expect(result.questions.map((q) => q.correctShare)).toEqual(marks);
});
