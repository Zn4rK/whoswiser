import { describe, expect, it } from "vitest";
import { bankSv } from "../src/bank";
import { CODE_ALPHABET, CODE_LENGTH, DUEL_ROUNDS, POOL_SET_SIZE, QUESTIONS_PER_ROUND } from "../src/config";
import { AnswerResultSchema, DuelViewSchema, QuestionViewSchema } from "../src/contract";
import { answerQuestion, joinDuel, newDuel, revealQuestion, viewFor } from "../src/duel";
import { loadBank } from "../src/questions";
import seed from "../src/questions/seed.sv.json";
import { createRng, hashSeed, randomCode, shuffled } from "../src/rng";
import { categoryChoices, MIXED_CATEGORY, poolSets, selectRound } from "../src/select";
import { closeSlot, openSlot } from "../src/slots";
import { makeBank, playTurn } from "./helpers";

describe("rng", () => {
  it("is deterministic per seed and differs between seeds", () => {
    const a = createRng("x"), b = createRng("x"), c = createRng("y");
    const take = (r: () => number) => [r(), r(), r()];
    const first = take(a);
    expect(take(b)).toEqual(first);
    expect(take(c)).not.toEqual(first);
    expect(first.every((n) => n >= 0 && n < 1)).toBe(true);
    expect(hashSeed("abc")).toBe(hashSeed("abc"));
  });

  it("shuffles without losing items and makes readable codes", () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    expect(shuffled(items, createRng(1)).sort()).toEqual(items);
    const code = randomCode(CODE_ALPHABET, CODE_LENGTH, createRng(2));
    expect(code).toMatch(/^[A-HJKMNP-Z2-9]{5}$/);
  });
});

describe("question bank", () => {
  it("rejects bad rows", () => {
    const ok = { id: "a", topic: "T", question: "Q?", options: ["1", "2", "3", "4"], answer: 0, category: "C", difficulty: 1 };
    expect(loadBank([ok]).all).toHaveLength(1);
    expect(() => loadBank([{ ...ok, options: ["1", "2", "3"] }])).toThrow();
    expect(() => loadBank([{ ...ok, answer: 4 }])).toThrow();
    expect(() => loadBank([ok, ok])).toThrow(/Duplicate question id/);
    expect(() => loadBank([{ ...ok, options: ["1", "1", "3", "4"] }])).toThrow(/Duplicate options/);
  });

  it.each([["seed", loadBank(seed)], ["active", bankSv]])("the %s bank can fill a duel and at least one pool set", (_, bank) => {
    expect(bank.all.length).toBeGreaterThanOrEqual(DUEL_ROUNDS * QUESTIONS_PER_ROUND);
    expect(poolSets(bank).length).toBeGreaterThanOrEqual(1);
    expect(poolSets(bank)[0]!.questionIds).toHaveLength(POOL_SET_SIZE);
    const state = newDuel("d", "AAAAA", { id: "a", name: "A" }, 0);
    joinDuel(state, { id: "b", name: "B" }, 0);
    for (let seat = 0 as 0 | 1, now = 0; state.rounds.length < DUEL_ROUNDS; seat = seat ? 0 : 1) now = playTurnAny(state, seat, bank, now);
    expect(new Set(state.rounds.flatMap((r) => r.questionIds)).size).toBe(DUEL_ROUNDS * QUESTIONS_PER_ROUND);
  });
});

function playTurnAny(state: Parameters<typeof playTurn>[0], seat: 0 | 1, bank: Parameters<typeof playTurn>[2], now: number) {
  // Real banks don't mark the right option as "right"; any answer will do here.
  return playTurn(state, seat, bank, now, () => false);
}

describe("selection", () => {
  const bank = makeBank(3, 4);
  it("prefers unseen questions and orders a round easy to hard", () => {
    const seen = new Set(["c0q0", "c0q1"]);
    const ids = selectRound(bank, "Cat 0", { used: new Set(), seen }, createRng(1));
    expect(ids).toContain("c0q2");
    expect(ids).toContain("c0q3");
    expect(ids.filter((id) => seen.has(id))).toHaveLength(1);
    const levels = ids.map((id) => bank.byId.get(id)!.difficulty);
    expect(levels).toEqual([...levels].sort());
  });

  it("falls back to a mixed round when no category has enough left", () => {
    const used = new Set(bank.all.filter((q) => !q.id.endsWith("q0") && !q.id.endsWith("q1")).map((q) => q.id));
    expect(categoryChoices(bank, used, null, createRng(1))).toEqual([MIXED_CATEGORY]);
    expect(selectRound(bank, MIXED_CATEGORY, { used, seen: new Set() }, createRng(1))).toHaveLength(3);
    expect(() => selectRound(bank, MIXED_CATEGORY, { used: new Set(bank.all.map((q) => q.id)), seen: new Set() }, createRng(1))).toThrow();
  });
});

describe("sources and evidence", () => {
  const row = {
    id: "a", topic: "T", question: "Q?", options: ["1", "2", "3", "4"], answer: 0, category: "C", difficulty: 1,
    explanation: "Why.", source: { title: "Wikipedia: Q", url: "https://sv.wikipedia.org/wiki/Q" },
    evidence: "SECRET PASSAGE", answer_aliases: ["ALIASWORD"],
  };
  const rows = [row, ...["b", "c"].map((id) => ({ ...row, id }))];

  it("shows the source after the answer and never the evidence", () => {
    const bank = loadBank(rows);
    const state = newDuel("d", "AAAAA", { id: "a", name: "A" }, 0);
    joinDuel(state, { id: "b", name: "B" }, 0);
    state.rounds.push({ category: "C", pickedBy: 0, questionIds: ["a", "b", "c"], slots: [[null, null, null], [null, null, null]] });
    const q = revealQuestion(state, 0, bank, 0);
    expect(JSON.stringify(q)).not.toMatch(/SECRET|wikipedia|Why|ALIASWORD/);
    const result = answerQuestion(state, 0, { round: 0, index: 0, choice: 0 }, bank, q.startsAt);
    expect(result.source).toEqual(row.source);
    expect(result.explanation).toBe("Why.");
    expect(JSON.stringify([result, viewFor(state, 0, bank)])).not.toMatch(/SECRET|ALIASWORD/);
  });

  it("the shipped bank carries no evidence or aliases", () => {
    expect(bankSv.all.some((q) => "evidence" in q || "answer_aliases" in q)).toBe(false);
  });
});

describe("contract", () => {
  it("engine output matches the wire schemas and never leaks the answer", () => {
    const bank = makeBank();
    const state = newDuel("d", "AAAAA", { id: "a", name: "A" }, 0);
    joinDuel(state, { id: "b", name: "B" }, 0);
    playTurn(state, 0, bank, 0);
    DuelViewSchema.parse(viewFor(state, 0, bank));
    DuelViewSchema.parse(viewFor(state, 1, bank));
    const q = revealQuestion(state, 1, bank, 0);
    expect(Object.keys(QuestionViewSchema.parse(q))).not.toContain("answer");
    expect(q).not.toHaveProperty("explanation");
    expect(q).not.toHaveProperty("source");
    AnswerResultSchema.parse(answerQuestion(state, 1, { round: 0, index: 0, choice: 1 }, bank, q.startsAt));
  });

  it("maps a shown choice back through the shuffled order", () => {
    const question = makeBank().all[0]!;
    const slot = openSlot("seed", 0);
    closeSlot(slot, question, slot.order.indexOf(0), slot.startsAt + 10);
    expect(slot).toMatchObject({ choice: 0, correct: true, elapsedMs: 10 });
  });
});
