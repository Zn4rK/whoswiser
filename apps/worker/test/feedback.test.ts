import { exports } from "cloudflare:workers";
import { expect, it } from "vitest";
import { AnswerResultSchema, type AnswerResult, type DuelView, type PoolNext, type QuestionStatsView, type QuestionView } from "@klokduell/shared";
import { ANSWER_STREAM, answerResponse } from "../src/record";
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
