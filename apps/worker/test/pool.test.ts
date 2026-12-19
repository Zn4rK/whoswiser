import { describe, expect, it } from "vitest";
import { PoolOverviewSchema, PoolResultSchema, type AnswerResult, type PoolNext, type PoolOverview, type QuestionView } from "@klokduell/shared";
import { bankSv } from "@klokduell/shared/bank";
import { Player } from "./client";

/** Plays a whole set. `aim` decides per question whether to pick the right option (learned from a scout run). */
async function playSet(player: Player, setId: string, choose: (index: number) => number) {
  const correct: number[] = [];
  for (;;) {
    const q = await player.call<QuestionView>("POST", `/pool/sets/${setId}/reveal`);
    const result = await player.call<AnswerResult>("POST", `/pool/sets/${setId}/answer`, { round: 0, index: q.index, choice: choose(q.index) });
    correct.push(result.correct ? 1 : 0);
    if (result.done) return correct;
  }
}

describe("pool mode over HTTP", () => {
  it("hands out unplayed sets and ranks only real players", async () => {
    const anna = await Player.signUp("Anna");
    const next = await anna.call<PoolNext>("POST", "/pool/next");
    expect(next.ticket).toMatchObject({ number: 1, questionCount: 10, answered: 0 });
    const setId = next.ticket!.setId;

    expect((await anna.raw("GET", `/pool/sets/${setId}/result`)).status).toBe(409);
    const marks = await playSet(anna, setId, () => 0);
    expect((await anna.raw("POST", `/pool/sets/${setId}/reveal`)).status).toBe(409);

    // First player: alone, no percentile, nothing simulated.
    const alone = PoolResultSchema.parse(await anna.call("GET", `/pool/sets/${setId}/result`));
    const score = marks.reduce((a, b) => a + b, 0);
    expect(alone).toMatchObject({ players: 1, rank: 1, percentile: null, simulated: false, score });
    expect(alone.distribution[score]).toBe(1);
    expect(alone.questions.map((q) => q.correctShare)).toEqual(marks);

    // Finished sets are not handed out again.
    const after = await anna.call<PoolNext>("POST", "/pool/next");
    expect(after.setsPlayed).toBe(1);
    expect(after.ticket?.setId).not.toBe(setId);

    // Two more players on the same set change Anna's standing.
    const bo = await Player.signUp("Bo");
    const cy = await Player.signUp("Cy");
    expect((await bo.call<PoolNext>("POST", "/pool/next")).ticket?.setId).toBe(setId);
    await playSet(bo, setId, () => 1);
    await playSet(cy, setId, () => 2);
    const later = await anna.call("GET", `/pool/sets/${setId}/result`).then((r) => PoolResultSchema.parse(r));
    expect(later.players).toBe(3);
    expect(later.distribution.reduce((a, b) => a + b, 0)).toBe(3);
    expect(later.percentile).not.toBeNull();
    expect(later.rank).toBeGreaterThanOrEqual(1);
    expect(later.rank).toBeLessThanOrEqual(3);
  });

  it("resumes a half-played set", async () => {
    const dan = await Player.signUp("Dan");
    const { ticket } = await dan.call<PoolNext>("POST", "/pool/next");
    for (let i = 0; i < 3; i++) {
      const q = await dan.call<QuestionView>("POST", `/pool/sets/${ticket!.setId}/reveal`);
      await dan.call("POST", `/pool/sets/${ticket!.setId}/answer`, { round: 0, index: q.index, choice: 0 });
    }
    expect((await dan.call<PoolNext>("POST", "/pool/next")).ticket).toMatchObject({ setId: ticket!.setId, answered: 3 });
    expect((await dan.raw("POST", "/pool/sets/nope/reveal")).status).toBe(404);
  });

  it("plays a category's own sets, ranked separately from the mixed ones", async () => {
    const category = bankSv.categories[0]!;
    const eva = await Player.signUp("Eva");
    const before = PoolOverviewSchema.parse(await eva.call("GET", "/pool"));
    expect(before.mixed.setsPlayed).toBe(0);
    expect(before.categories).toHaveLength(bankSv.categories.length);
    const shelf = before.categories.find((c) => c.category === category)!;
    expect(shelf.setsTotal).toBeGreaterThanOrEqual(1);

    const next = await eva.call<PoolNext>("POST", "/pool/next", { category });
    expect(next).toMatchObject({ category, setsPlayed: 0, setsTotal: shelf.setsTotal });
    expect(next.ticket).toMatchObject({ number: 1, category, questionCount: 10, answered: 0 });
    const setId = next.ticket!.setId;
    expect(setId).not.toMatch(/^s\d+$/);

    // Every question is from the category.
    const first = await eva.call<QuestionView>("POST", `/pool/sets/${setId}/reveal`);
    expect(first.category).toBe(category);
    await eva.call("POST", `/pool/sets/${setId}/answer`, { round: 0, index: 0, choice: 0 });
    // A begun set is handed out again until it is finished, in its own category only.
    expect((await eva.call<PoolNext>("POST", "/pool/next", { category })).ticket).toMatchObject({ setId, answered: 1 });
    expect((await eva.call<PoolNext>("POST", "/pool/next")).ticket?.category).toBeNull();
    await playSet(eva, setId, () => 0);

    const result = PoolResultSchema.parse(await eva.call("GET", `/pool/sets/${setId}/result`));
    expect(result).toMatchObject({ category, number: 1, simulated: false });
    expect(result.players).toBeGreaterThanOrEqual(1);

    const after = await eva.call<PoolOverview>("GET", "/pool");
    expect(after.categories.find((c) => c.category === category)!.setsPlayed).toBe(1);
    expect(after.mixed.setsPlayed).toBe(0);
    const second = await eva.call<PoolNext>("POST", "/pool/next", { category });
    expect(second.setsPlayed).toBe(1);
    if (shelf.setsTotal > 1) expect(second.ticket?.setId).not.toBe(setId);
    else expect(second.ticket).toBeNull();

    // Another player on the same category set is ranked against Eva.
    const finn = await Player.signUp("Finn");
    expect((await finn.call<PoolNext>("POST", "/pool/next", { category })).ticket?.setId).toBe(setId);
    await playSet(finn, setId, () => 1);
    expect((await eva.call<{ players: number }>("GET", `/pool/sets/${setId}/result`)).players).toBe(result.players + 1);

    expect((await eva.raw("POST", "/pool/next", { category: "Finns inte" })).status).toBe(400);
  });
});
