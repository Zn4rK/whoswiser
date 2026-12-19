import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ANSWER_TIME_MS, DuelViewSchema, loadBank, poolSets, PoolResultSchema, TOPIC_INTRO_MS, type DuelView, type Question } from "@whoswiser/shared";
import { LocalBackend } from "../src/backend/local";
import { simulatePoolField, simulateQuestionStats } from "../src/backend/sim";
import { memoryStorage } from "../src/backend/storage";

const rows: Question[] = Array.from({ length: 48 }, (_, i) => ({
  id: `q${i}`,
  topic: `Rubrik ${i}`,
  question: `Fråga ${i}?`,
  options: ["rätt", "fel a", "fel b", "fel c"],
  answer: 0,
  category: `Kategori ${i % 8}`,
  difficulty: ((i % 3) + 1) as 1 | 2 | 3,
}));
const bank = loadBank(rows);
const DELAYS: [number, number] = [1_000, 2_000];

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

async function playMyTurn(backend: LocalBackend, duelId: string): Promise<DuelView> {
  for (;;) {
    const duel = await backend.getDuel(duelId);
    if (duel.action === "pick") await backend.pickCategory(duelId, duel.categoryChoices[0]!);
    else if (duel.action === "play") {
      const q = await backend.revealQuestion(duelId);
      expect(JSON.stringify(q)).not.toContain('"answer"');
      vi.advanceTimersByTime(TOPIC_INTRO_MS + 1_500);
      await backend.answerQuestion(duelId, { round: q.round, index: q.index, choice: q.options.indexOf("rätt") });
    } else return duel;
  }
}

describe("LocalBackend duel", () => {
  it("plays a whole duel against the simulated friend", async () => {
    const backend = new LocalBackend(bank, memoryStorage(), { simDelayMs: DELAYS });
    expect(await backend.currentUser()).toBeNull();
    await backend.signUp("Alex");
    const changes = vi.fn();
    backend.watch(null, changes);

    const created = await backend.createDuel();
    expect(created).toMatchObject({ status: "open", action: "pick" });
    let duel = await playMyTurn(backend, created.id);
    expect(duel).toMatchObject({ status: "open", action: "wait" });

    vi.advanceTimersByTime(DELAYS[0]);
    duel = await backend.getDuel(created.id);
    expect(duel.status).toBe("active");
    expect(duel.players[1]!.name).toBeTruthy();

    for (let turns = 0; duel.status !== "finished" && turns < 10; turns++) {
      vi.advanceTimersByTime(DELAYS[1]);
      duel = await playMyTurn(backend, created.id);
    }
    DuelViewSchema.parse(duel);
    expect(duel).toMatchObject({ status: "finished", action: "done" });
    expect(duel.scores[0]).toBe(18);
    expect(duel.rounds.every((r) => r.questions.every((q) => q.them !== null))).toBe(true);
    expect(changes).toHaveBeenCalled();

    const rematch = await backend.rematch(created.id);
    expect(rematch).toMatchObject({ status: "active", action: "pick", you: 0 });
    expect((await backend.rematch(created.id)).id).toBe(rematch.id);
    expect(await backend.listDuels()).toHaveLength(2);
  });

  it("joins a simulated host by code and rejects malformed codes", async () => {
    const backend = new LocalBackend(bank, memoryStorage(), { simDelayMs: DELAYS });
    await backend.signUp("Alex");
    await expect(backend.peekInvite("nope!")).rejects.toMatchObject({ code: "not_found" });
    const invite = await backend.peekInvite("abcde");
    expect(invite).toMatchObject({ code: "ABCDE", joinable: true });
    const duel = await backend.joinDuel("abcde");
    expect(duel).toMatchObject({ you: 1, action: "play", status: "active" });
    expect(duel.players[0]!.name).toBe(invite.hostName);
    expect((await backend.joinDuel("ABCDE")).id).toBe(duel.id);
  });

  it("persists and resumes, including a pending simulated turn", async () => {
    const storage = memoryStorage();
    const first = new LocalBackend(bank, storage, { simDelayMs: DELAYS });
    await first.signUp("Alex");
    const created = await first.createDuel();
    await playMyTurn(first, created.id);

    vi.clearAllTimers();
    const second = new LocalBackend(bank, storage, { simDelayMs: DELAYS });
    expect((await second.currentUser())?.name).toBe("Alex");
    vi.advanceTimersByTime(DELAYS[0] + DELAYS[1]);
    expect(await second.getDuel(created.id)).toMatchObject({ status: "active", action: "play" });
  });

  it("counts an unanswered question as wrong once the time is up", async () => {
    const backend = new LocalBackend(bank, memoryStorage(), { simDelayMs: DELAYS });
    await backend.signUp("Alex");
    const duel = await backend.createDuel();
    await backend.pickCategory(duel.id, duel.categoryChoices[0]!);
    const q = await backend.revealQuestion(duel.id);
    vi.advanceTimersByTime(TOPIC_INTRO_MS + ANSWER_TIME_MS + 5_000);
    const result = await backend.answerQuestion(duel.id, { round: 0, index: 0, choice: q.options.indexOf("rätt") });
    expect(result).toMatchObject({ correct: false, timedOut: true });
  });
});

describe("LocalBackend pool", () => {
  it("plays set after set against a simulated, labelled field", async () => {
    const backend = new LocalBackend(bank, memoryStorage());
    await backend.signUp("Alex");
    const total = (await backend.poolNext()).setsTotal;
    expect(total).toBe(4);

    for (let n = 1; n <= total; n++) {
      const { ticket } = await backend.poolNext();
      expect(ticket).toMatchObject({ number: n, answered: 0 });
      await expect(backend.poolResult(ticket!.setId)).rejects.toMatchObject({ code: "set_not_finished" });
      for (let i = 0; i < 10; i++) {
        const q = await backend.poolReveal(ticket!.setId);
        vi.advanceTimersByTime(TOPIC_INTRO_MS + 2_000);
        await backend.poolAnswer(ticket!.setId, { round: 0, index: q.index, choice: i < 8 ? q.options.indexOf("rätt") : null });
      }
      const result = PoolResultSchema.parse(await backend.poolResult(ticket!.setId));
      expect(result).toMatchObject({ score: 8, simulated: true, number: n });
      expect(result.players).toBeGreaterThan(100);
      expect(result.distribution.reduce((a, b) => a + b, 0)).toBe(result.players);
      expect(result.percentile).toBeGreaterThan(50);
    }
    expect(await backend.poolNext()).toMatchObject({ ticket: null, setsPlayed: total });
  });

  it("generates a stable, spread-out field", () => {
    const set = poolSets(bank)[0]!;
    const field = simulatePoolField(set, bank);
    expect(simulatePoolField(set, bank)).toEqual(field);
    expect(new Set(field.map((e) => e.score)).size).toBeGreaterThanOrEqual(6);
  });
});

describe("LocalBackend statistics, reports and profile", () => {
  it("shows simulated question statistics and builds the player's profile", async () => {
    const backend = new LocalBackend(bank, memoryStorage());
    await backend.signUp("Alex");
    expect(await backend.profile()).toMatchObject({ answered: 0, strongest: null, simulated: true });

    const { ticket } = await backend.poolNext();
    let right = 0;
    for (let i = 0; i < 10; i++) {
      const q = await backend.poolReveal(ticket!.setId);
      vi.advanceTimersByTime(TOPIC_INTRO_MS + 2_000);
      const result = await backend.poolAnswer(ticket!.setId, { round: 0, index: q.index, choice: i % 2 ? q.options.indexOf("rätt") : null });
      expect(result.stats).toMatchObject({ simulated: true });
      expect(result.stats!.attempts).toBeGreaterThan(60);
      expect(result.stats!.correctShare).not.toBeNull();
      right += result.correct ? 1 : 0;
      // Asking again must not count the answer twice.
      await backend.poolAnswer(ticket!.setId, { round: 0, index: q.index, choice: 0 });
    }
    const profile = await backend.profile();
    expect(profile).toMatchObject({ answered: 10, correct: right, simulated: true });
    expect(profile.categories.reduce((sum, c) => sum + c.answered, 0)).toBe(10);
    expect(profile.scopes.global.answered).toBe(10);
  });

  it("takes one report per answered question", async () => {
    const backend = new LocalBackend(bank, memoryStorage());
    await backend.signUp("Alex");
    await expect(backend.reportQuestion({ questionId: "q0", reason: "outdated" })).rejects.toMatchObject({ code: "not_answered" });
    const { ticket } = await backend.poolNext();
    const q = await backend.poolReveal(ticket!.setId);
    const result = await backend.poolAnswer(ticket!.setId, { round: 0, index: q.index, choice: 0 });
    expect(await backend.reportQuestion({ questionId: result.questionId, reason: "outdated", note: "Gammal" })).toEqual({ accepted: true });
    expect(await backend.reportQuestion({ questionId: result.questionId, reason: "typo" })).toEqual({ accepted: false });
  });

  it("simulates plausible, stable statistics per question", () => {
    const question = bank.all[0]!;
    const stats = simulateQuestionStats(question);
    expect(simulateQuestionStats(question)).toEqual(stats);
    expect(stats.optionCounts[question.answer]).toBe(stats.correct);
    expect(Math.abs(stats.optionCounts.reduce((a, b) => a + b, 0) - stats.attempts)).toBeLessThanOrEqual(3);
  });
});

describe("LocalBackend category sets", () => {
  it("plays through a category and says when it is finished", async () => {
    const backend = new LocalBackend(bank, memoryStorage());
    await backend.signUp("Alex");
    const category = "Kategori 3"; // 6 of the 48 test questions: no full set
    expect((await backend.poolNext(category)).ticket).toBeNull();
    await expect(backend.poolNext("Finns inte")).rejects.toMatchObject({ code: "invalid_category" });

    const big = loadBank(rows.map((row, i) => ({ ...row, category: i < 20 ? "Stor" : "Liten" })));
    const second = new LocalBackend(big, memoryStorage());
    await second.signUp("Alex");
    expect((await second.poolOverview()).categories).toEqual([
      { category: "Liten", setsTotal: 2, setsPlayed: 0 },
      { category: "Stor", setsTotal: 2, setsPlayed: 0 },
    ]);
    for (let n = 1; n <= 2; n++) {
      const { ticket } = await second.poolNext("Stor");
      expect(ticket).toMatchObject({ category: "Stor", number: n });
      for (let i = 0; i < 10; i++) {
        const q = await second.poolReveal(ticket!.setId);
        expect(q.category).toBe("Stor");
        vi.advanceTimersByTime(TOPIC_INTRO_MS + 1_000);
        await second.poolAnswer(ticket!.setId, { round: 0, index: q.index, choice: 0 });
        if (i === 4) expect((await second.poolNext("Stor")).ticket).toMatchObject({ setId: ticket!.setId, answered: 5 });
      }
      expect(await second.poolResult(ticket!.setId)).toMatchObject({ category: "Stor", number: n, simulated: true });
    }
    expect(await second.poolNext("Stor")).toMatchObject({ ticket: null, setsPlayed: 2, setsTotal: 2 });
    // The mixed sets are untouched, and prefer what the player has not seen in the category sets.
    const mixed = await second.poolNext();
    expect(mixed).toMatchObject({ category: null, setsPlayed: 0 });
    expect(mixed.ticket).not.toBeNull();
  });
});
