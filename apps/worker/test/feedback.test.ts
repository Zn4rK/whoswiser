import { env, exports } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { expect, it } from "vitest";
import { AnswerResultSchema, type AnswerResult, type DuelView, type PoolNext, type QuestionStatsView, type QuestionView } from "@whoswiser/shared";
import { ANSWER_STREAM, answerResponse } from "../src/record";
import { userStub } from "../src/env";
import { Player } from "./client";

it("sends a verdict before stats resolve, and keeps the recording alive after disconnect", async () => {
  const pending: Promise<unknown>[] = [];
  const ctx = { waitUntil(task: Promise<unknown>) { pending.push(task); } };
  let finish!: (stats: QuestionStatsView) => void;
  const slow = new Promise<QuestionStatsView>((resolve) => { finish = resolve; });
  const verdict: AnswerResult = {
    questionId: "q", correct: true, correctChoice: 2, timedOut: false, elapsedMs: 200,
    done: false, explanation: null, source: null, opponent: null, stats: null,
  };
  const reply = await answerResponse(ctx, verdict, slow, true);
  const reader = reply.body!.getReader();
  const first = await reader.read();
  expect(JSON.parse(new TextDecoder().decode(first.value))).toEqual(verdict);
  await reader.cancel();
  expect(pending).toHaveLength(1);
  finish({ attempts: 1, difficulty: "medium", correctShare: null, simulated: false });
  await Promise.all(pending);
});

it("streams a locked duel answer while the opponent's home index is blocked", async () => {
  const anna = await Player.signUp("Anna");
  const bo = await Player.signUp("Bo");
  const duel = await anna.call<DuelView>("POST", "/duels");
  await bo.call("POST", `/invites/${duel.code}/join`);
  const path = "/duels/" + duel.id;
  await anna.call("POST", path + "/category", { category: duel.categoryChoices[0], open: true });

  let release!: () => void;
  const blocked = new Promise<void>((resolve) => { release = resolve; });
  let ready!: () => void;
  const started = new Promise<void>((resolve) => { ready = resolve; });
  let released = false;
  const busy = runInDurableObject(userStub(env, bo.id), (_, ctx) => ctx.blockConcurrencyWhile(async () => {
    ready();
    await blocked;
    released = true;
  }));
  await started;
  // Bound a regression without relying on a particular request latency.
  const timeout = setTimeout(release, 2000);
  try {
    const response = await exports.default.fetch("http://test/api" + path + "/answer", {
      method: "POST",
      headers: { Authorization: "Bearer " + anna.session.token, Accept: ANSWER_STREAM },
      body: JSON.stringify({ round: 0, index: 0, choice: 1 }),
    });
    expect(response.status).toBe(200);
    const reader = response.body!.getReader();
    const first = AnswerResultSchema.parse(JSON.parse(new TextDecoder().decode((await reader.read()).value)));
    expect(first.stats).toBeNull();
    expect(released).toBe(false);
    const saved = await anna.call<DuelView>("GET", path);
    expect(saved.rounds[0]!.questions[0]!.you).toBe(first.correct ? "right" : "wrong");
    release();
    const second = AnswerResultSchema.parse(JSON.parse(new TextDecoder().decode((await reader.read()).value)));
    expect(second.stats?.attempts).toBeGreaterThan(0);
    for (const player of [anna, bo]) {
      expect(await player.call("GET", "/duels")).toEqual([await player.call("GET", path)]);
    }
  } finally {
    clearTimeout(timeout);
    release();
    await busy;
  }
});

it("keeps the newest home view when duel updates arrive out of order", async () => {
  const player = await Player.signUp("Alva");
  const duel = await player.call<DuelView>("POST", "/duels");
  await userStub(env, player.id).putDuel({ ...duel, updatedAt: duel.updatedAt - 1 });
  expect(await player.call("GET", "/duels")).toEqual([duel]);
});

for (const mode of ["pool", "duel"]) {
  it(`streams the locked ${mode} choice, keeps retries idempotent and accepts legacy clients`, async () => {
    const user = await Player.signUp("Alva");
    let path: string;
    if (mode === "duel") {
      const duel = await user.call<DuelView>("POST", "/duels");
      path = "/duels/" + duel.id;
      await user.call("POST", path + "/category", { category: duel.categoryChoices[0] });
    } else {
      const plan = await user.call<PoolNext>("POST", "/pool/next");
      path = "/pool/sets/" + plan.ticket!.setId;
    }
    const q = await user.call<QuestionView>("POST", path + "/reveal");
    expect(q.startsAt - q.serverNow).toBe(650);
    expect(q.timeLimitMs).toBe(20_000);
    expect(q).not.toHaveProperty("correctChoice");
    const answer = { round: q.round, index: q.index, choice: 1 };
    const submit = (body: typeof answer) => exports.default.fetch("http://test/api" + path + "/answer", {
      method: "POST",
      headers: { Authorization: "Bearer " + user.session.token, Accept: "application/x-ndjson" },
      body: JSON.stringify(body),
    });
    const invalid = await submit({ ...answer, choice: 9 });
    expect(invalid.status).toBe(400);
    expect(invalid.headers.get("Content-Type")).toContain("application/json");
    const response = await submit(answer);
    expect(response.headers.get("Content-Type")).toContain("application/x-ndjson");
    const text = new TextDecoder().decode(await response.arrayBuffer());
    const lines = text.trim().split("\n").map((line) => AnswerResultSchema.parse(JSON.parse(line)));
    expect(lines).toHaveLength(2);
    const first = lines[0]!;
    expect(first.stats).toBeNull();
    expect(first.correct).toBe(first.correctChoice === answer.choice);
    expect(lines[1]?.stats?.attempts).toBeGreaterThan(0);
    expect(lines[1]).toEqual({ ...first, stats: lines[1]!.stats });
    const retry = await user.call<AnswerResult>("POST", path + "/answer", { ...answer, choice: 3 });
    expect(retry).toEqual(lines[1]);
    expect(await user.call("GET", "/profile")).toMatchObject({ answered: 1 });
  });
}
