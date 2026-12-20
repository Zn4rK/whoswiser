import { describe, expect, it } from "vitest";
import { aggregate, answerPoolQuestion, buildPoolResult, entryOf, isRunFinished, newPoolRun, revealPoolQuestion, type PoolEntry } from "../src/pool";
import { nextPoolSet, poolSets } from "../src/select";
import { GameError } from "../src/errors";
import { makeBank } from "./helpers";

const bank = makeBank();
const sets = poolSets(bank);
const entry = (score: number, timeMs: number): PoolEntry => ({ score, timeMs, marks: Array.from({ length: 10 }, (_, i) => i < score) });

describe("pool sets", () => {
  it("splits the bank into full, disjoint sets and is deterministic", () => {
    expect(sets).toHaveLength(4);
    const ids = sets.flatMap((s) => s.questionIds);
    expect(new Set(ids).size).toBe(40);
    expect(poolSets(bank)).toEqual(sets);
  });

  it("hands out the first set the player has not played", () => {
    expect(nextPoolSet(sets, { played: new Set() })?.id).toBe("s001");
    expect(nextPoolSet(sets, { played: new Set(["s001", "s002"]) })?.id).toBe("s003");
    expect(nextPoolSet(sets, { played: new Set(sets.map((s) => s.id)) })).toBeNull();
  });
});

describe("pool run", () => {
  it("overlaps a category tap with the intro without replacing an open clock", () => {
    const set = sets[0]!;
    const run = newPoolRun(set, "u1");
    const first = revealPoolQuestion(run, set, bank, 1000, "pick");
    expect(first).toMatchObject({ startsAt: 1420, timeLimitMs: 20000 });
    expect(revealPoolQuestion(run, set, bank, 1230).startsAt).toBe(1420);
    answerPoolQuestion(run, set, { round: 0, index: 0, choice: 1 }, bank, 2000);
    const next = revealPoolQuestion(run, set, bank, 3000);
    expect(next.startsAt).toBe(3650);
    expect(revealPoolQuestion(run, set, bank, 3150, "pick").startsAt).toBe(3650);
  });

  it("plays through a set and scores it", () => {
    const set = sets[0]!;
    const run = newPoolRun(set, "u1");
    let now = 0;
    for (let i = 0; i < 10; i++) {
      const q = revealPoolQuestion(run, set, bank, now);
      expect(q).toMatchObject({ index: i, total: 10 });
      now = q.startsAt + 3_000;
      const right = q.options.indexOf("right");
      const result = answerPoolQuestion(run, set, { round: 0, index: i, choice: i < 7 ? right : (right + 1) % 4 }, bank, now);
      expect(result.done).toBe(i === 9);
    }
    expect(isRunFinished(run)).toBe(true);
    expect(entryOf(run)).toMatchObject({ score: 7, timeMs: 30_000 });
    expect(() => revealPoolQuestion(run, set, bank, now)).toThrow(GameError);
  });

  it("resumes at the open question and times out an abandoned one", () => {
    const set = sets[0]!;
    const run = newPoolRun(set, "u1");
    const first = revealPoolQuestion(run, set, bank, 0);
    expect(revealPoolQuestion(run, set, bank, 5_000).startsAt).toBe(first.startsAt);
    expect(revealPoolQuestion(run, set, bank, 120_000).index).toBe(1);
    expect(run.slots[0]).toMatchObject({ correct: false, choice: null });
  });

  it("reviews the original option text after shuffling and omits the timeout penalty from personal times", () => {
    const set = sets[0]!;
    const run = newPoolRun(set, "u1");
    const picks = ["right", "wrong b", null];
    let now = 0;
    for (const index of set.questionIds.keys()) {
      const q = revealPoolQuestion(run, set, bank, now);
      const picked = picks[index] ?? null;
      const choice = picked === null ? null : q.options.indexOf(picked);
      now = q.startsAt + index * 350;
      answerPoolQuestion(run, set, { round: 0, index, choice }, bank, now);
    }
    const mine = entryOf(run);
    const review = buildPoolResult(set, mine, aggregate([mine], mine), bank, false, run.slots);
    expect(review.timeMs).toBe(350 + 8 * 20_000);
    expect(review.questions[0]).toMatchObject({ you: "right", yourAnswer: "right", elapsedMs: 0, timedOut: false });
    expect(review.questions[1]).toMatchObject({
      you: "wrong", yourAnswer: "wrong b", correctAnswer: "right", elapsedMs: 350, timedOut: false,
      explanation: "Because.", source: null,
    });
    expect(review.questions[2]).toMatchObject({ you: "wrong", yourAnswer: null, timedOut: true });
    expect(review.questions[2]).not.toHaveProperty("elapsedMs");
  });
});

describe("pool ranking", () => {
  const mine = entry(7, 40_000);
  const field = [entry(10, 30_000), entry(7, 35_000), entry(7, 50_000), entry(3, 20_000), mine];

  it("ranks by score, then time", () => {
    const stats = aggregate(field, mine);
    expect(stats).toMatchObject({ players: 5, ahead: 2 });
    expect(stats.distribution).toEqual([0, 0, 0, 1, 0, 0, 0, 3, 0, 0, 1]);
    expect(stats.rightCounts[0]).toBe(5);
    expect(stats.rightCounts[9]).toBe(1);
    const result = buildPoolResult(sets[0]!, mine, stats, bank, false);
    expect(result).toMatchObject({ rank: 3, percentile: 50, players: 5, score: 7, simulated: false });
    expect(result.questions[0]).toMatchObject({ you: "right", correctShare: 1, correctAnswer: "right" });
    expect(result.questions[9]).toMatchObject({ you: "wrong", correctShare: 0.2 });
    // Marks alone can't tell us which answer the player chose or whether time ran out.
    for (const key of ["yourAnswer", "timedOut", "elapsedMs"]) expect(result.questions[9]).not.toHaveProperty(key);
  });

  it("has no percentile when the player is alone", () => {
    const result = buildPoolResult(sets[0]!, mine, aggregate([mine], mine), bank, false);
    expect(result).toMatchObject({ rank: 1, players: 1, percentile: null });
  });
});
