import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { findCategory, PoolOverviewSchema, PoolResultSchema, type AnswerResult, type PoolNext, type PoolOverview, type QuestionView } from "@whoswiser/shared";
import { bankSv } from "@whoswiser/shared/bank";
import { catalog } from "../src/catalog";
import { setStub } from "../src/env";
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
    const first = await anna.call<QuestionView>("POST", `/pool/sets/${setId}/reveal`);
    const marks = await playSet(anna, setId, () => 0);
    expect((await anna.raw("POST", `/pool/sets/${setId}/reveal`)).status).toBe(409);

    // First player: alone, no percentile, nothing simulated.
    const alone = PoolResultSchema.parse(await anna.call("GET", `/pool/sets/${setId}/result`));
    const score = marks.reduce((a, b) => a + b, 0);
    expect(alone).toMatchObject({ players: 1, rank: 1, percentile: null, simulated: false, score });
    expect(alone.distribution[score]).toBe(1);
    expect(alone.questions.map((q) => q.correctShare)).toEqual(marks);
    expect(alone.questions[0]).toMatchObject({
      category: first.category, topic: first.topic, yourAnswer: first.options[0], timedOut: false, elapsedMs: expect.any(Number),
    });
    for (const [index, id] of catalog.byId.get(setId)!.questionIds.entries()) {
      const q = bankSv.byId.get(id)!;
      expect(alone.questions[index]).toMatchObject({ category: q.category, explanation: q.explanation ?? null, source: q.source ?? null });
    }

    // Finished sets are not handed out again.
    expect(await anna.call("GET", "/pool")).not.toHaveProperty("resumeMixed");
    const after = await anna.call<PoolNext>("POST", "/pool/next");
    expect(after.setsPlayed).toBe(1);
    expect(after.ticket?.setId).not.toBe(setId);

    // Two more players on the same set change Anna's standing.
    const bo = await Player.signUp("Bo");
    const cy = await Player.signUp("Cy");
    expect((await bo.call<PoolNext>("POST", "/pool/next")).ticket?.setId).toBe(setId);
    await bo.call("POST", `/pool/sets/${setId}/reveal`);
    await bo.call("POST", `/pool/sets/${setId}/answer`, { round: 0, index: 0, choice: null });
    expect((await bo.raw("GET", `/pool/sets/${setId}/result`)).status).toBe(409);
    await playSet(bo, setId, () => 1);
    const bosReview = PoolResultSchema.parse(await bo.call("GET", `/pool/sets/${setId}/result`));
    expect(bosReview.questions[0]).toMatchObject({ timedOut: true, yourAnswer: null });
    expect(bosReview.questions[0]).not.toHaveProperty("elapsedMs");
    await playSet(cy, setId, () => 2);
    const later = await anna.call("GET", `/pool/sets/${setId}/result`).then((r) => PoolResultSchema.parse(r));
    expect(later.questions[0]).toMatchObject({ yourAnswer: first.options[0], timedOut: false, elapsedMs: alone.questions[0]!.elapsedMs });
    expect(later.players).toBe(3);
    expect(later.distribution.reduce((a, b) => a + b, 0)).toBe(3);
    expect(later.percentile).not.toBeNull();
    expect(later.rank).toBeGreaterThanOrEqual(1);
    expect(later.rank).toBeLessThanOrEqual(3);
  });

  it("can still review a finished result without a corresponding saved run", async () => {
    const player = await Player.guest("Liv");
    const set = catalog.mixed.at(-1)!;
    await runInDurableObject(setStub(env, set.id), (_, ctx) => {
      ctx.storage.sql.exec("INSERT INTO results VALUES (?, 0, 100000, ?)", player.id, "0".repeat(set.questionIds.length));
    });
    const result = PoolResultSchema.parse(await player.call("GET", `/pool/sets/${set.id}/result`));
    expect(result.questions[0]).toMatchObject({ you: "wrong", correctAnswer: expect.any(String) });
    expect(result.questions[0]).not.toHaveProperty("timedOut");
    expect(result.questions[0]).not.toHaveProperty("yourAnswer");
  });

  it("includes mixed progress in the picker without opening a question or offering quarantined sets", async () => {
    const user = await Player.signUp("Eli");
    const overview = async () => PoolOverviewSchema.parse(await user.call("GET", "/pool"));
    expect((await overview()).resumeMixed).toBeUndefined();
    const set = catalog.mixed.at(-2)!;
    const path = `/pool/sets/${set.id}`;
    await user.call("POST", path + "/reveal");
    await user.call("POST", path + "/answer", { round: 0, index: 0, choice: 1 });
    expect((await overview()).resumeMixed).toMatchObject({ setId: set.id, category: null, answered: 1 });
    expect((await user.raw("POST", path + "/answer", { round: 0, index: 1, choice: 0 })).status).toBe(409);
    const directory = env.DIRECTORY.get(env.DIRECTORY.idFromName("directory"));
    const id = set.questionIds[1]!;
    await directory.setQuarantined(id, true);
    try {
      expect((await overview()).resumeMixed).toBeUndefined();
    } finally {
      await directory.setQuarantined(id, false);
    }
    expect((await overview()).resumeMixed?.answered).toBe(1);
  });

  it("resumes a half-played set", async () => {
    const dan = await Player.signUp("Dan");
    const response = await dan.raw("POST", "/pool/next", { open: true });
    expect(response.ok).toBe(true);
    for (const stage of ["auth", "progress", "quarantine", "set", "worker"]) {
      expect(response.headers.get("Server-Timing")).toMatch(new RegExp(stage + ";dur=\\d+"));
    }
    const { ticket, question } = await response.json<PoolNext>();
    expect(question).toMatchObject({ index: 0, round: 0 });
    expect(question).not.toHaveProperty("answer");
    expect(question!.startsAt - question!.serverNow).toBeLessThanOrEqual(420);
    expect(question!.timeLimitMs).toBe(20_000);
    for (let i = 0; i < 3; i++) {
      const q = await dan.call<QuestionView>("POST", `/pool/sets/${ticket!.setId}/reveal`);
      await dan.call("POST", `/pool/sets/${ticket!.setId}/answer`, { round: 0, index: q.index, choice: 0 });
    }
    expect((await dan.call<PoolNext>("POST", "/pool/next")).ticket).toMatchObject({ setId: ticket!.setId, answered: 3 });
    const resumed = await dan.call<PoolNext>("POST", "/pool/next", { open: true });
    expect(resumed).toMatchObject({ ticket: { setId: ticket!.setId, answered: 3 }, question: { index: 3 } });
    const retry = await dan.call<PoolNext>("POST", "/pool/next", { open: true });
    expect(retry.question).toMatchObject({ startsAt: resumed.question!.startsAt, options: resumed.question!.options });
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
    expect(await eva.call("GET", "/pool")).not.toHaveProperty("resumeMixed");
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

  it("names every category's sets after its id in the taxonomy and gives each its own SetDO", async () => {
    const gun = await Player.signUp("Gun");
    const overview = PoolOverviewSchema.parse(await gun.call("GET", "/pool"));
    expect(overview.categories.map((c) => c.category)).toEqual(bankSv.categories);
    const setIds = new Set<string>();
    for (const { category, setsTotal } of overview.categories) {
      const known = findCategory(category);
      expect(known, category).toBeDefined();
      if (setsTotal === 0) continue;
      // The Swedish name and the id ask for the same set.
      const byName = await gun.call<PoolNext>("POST", "/pool/next", { category });
      const byId = await gun.call<PoolNext>("POST", "/pool/next", { category: known!.id });
      expect(byName.ticket!.setId).toMatch(new RegExp(`^${known!.id}-\\d{3}$`));
      expect(byId).toEqual(byName);
      setIds.add(byName.ticket!.setId);
    }
    expect(setIds.size).toBe(overview.categories.filter((c) => c.setsTotal > 0).length);

    // One set from a category with a long, accented name, start to finish.
    const category = overview.categories.filter((c) => c.setsTotal > 0 && /[åäö]/.test(c.category)).at(-1)?.category ?? overview.categories[0]!.category;
    const { ticket } = await gun.call<PoolNext>("POST", "/pool/next", { category });
    const first = await gun.call<QuestionView>("POST", `/pool/sets/${ticket!.setId}/reveal`);
    expect(first.category).toBe(category);
    await gun.call("POST", `/pool/sets/${ticket!.setId}/answer`, { round: 0, index: 0, choice: 0 });
    await playSet(gun, ticket!.setId, () => 0);
    expect(PoolResultSchema.parse(await gun.call("GET", `/pool/sets/${ticket!.setId}/result`))).toMatchObject({ setId: ticket!.setId, category, simulated: false });
    // An older name still reaches the category that replaced it.
    const legacy = await gun.raw("POST", "/pool/next", { category: "Djur och natur" });
    if (bankSv.categories.includes("Djur")) expect(((await legacy.json()) as PoolNext).category).toBe("Djur");
  });
});
