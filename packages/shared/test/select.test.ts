import { describe, expect, it } from "vitest";
import { bankSv } from "../src/bank";
import { POOL_SET_SIZE } from "../src/config";
import { isLocal, loadBank, type Question } from "../src/questions";
import { createRng } from "../src/rng";
import { answeredCount, newPoolRun, planNextSet, poolOverview } from "../src/pool";
import { categoryPoolSets, categorySlug, nextPoolSet, poolCatalog, poolSets, selectRound } from "../src/select";

/** One category; the first `locals` questions are Swedish or Nordic. */
function scoped(total: number, locals: number, category = "Cat"): Question[] {
  return Array.from({ length: total }, (_, i) => ({
    id: `${category}-${i}`,
    topic: "T",
    question: `Q ${i}?`,
    options: ["a", "b", "c", "d"],
    answer: 0,
    category,
    difficulty: 2 as const,
    scope: i < locals ? (i % 2 ? ("nordic" as const) : ("se" as const)) : ("global" as const),
  }));
}
const none = { used: new Set<string>(), seen: new Set<string>() };
const localCount = (bank: ReturnType<typeof loadBank>, ids: string[]) => ids.filter((id) => isLocal(bank.byId.get(id)!)).length;

describe("scope balance in a round", () => {
  it("takes one local and two global questions when the category has both", () => {
    const bank = loadBank(scoped(40, 30));
    for (let seed = 0; seed < 50; seed++) expect(localCount(bank, selectRound(bank, "Cat", none, createRng(seed)))).toBe(1);
  });

  it("falls back to what the category has rather than leaving it", () => {
    const allLocal = loadBank([...scoped(10, 10), ...scoped(10, 0, "Other")]);
    const round = selectRound(allLocal, "Cat", none, createRng(1));
    expect(round.every((id) => id.startsWith("Cat-"))).toBe(true);
    const allGlobal = loadBank(scoped(10, 0));
    expect(localCount(allGlobal, selectRound(allGlobal, "Cat", none, createRng(1)))).toBe(0);
  });

  it("prefers a fresh question of the wrong scope to a seen one of the right scope", () => {
    const bank = loadBank(scoped(8, 4));
    const seen = new Set(["Cat-0", "Cat-1", "Cat-2", "Cat-3"]); // every local one
    const round = selectRound(bank, "Cat", { used: new Set(), seen }, createRng(3));
    expect(round.some((id) => seen.has(id))).toBe(false);
  });

  it("never selects a quarantined question", () => {
    const bank = loadBank(scoped(12, 4));
    const blocked = new Set(["Cat-0", "Cat-1", "Cat-5", "Cat-6", "Cat-7"]);
    for (let seed = 0; seed < 50; seed++) {
      const round = selectRound(bank, "Cat", { ...none, blocked }, createRng(seed));
      expect(round.some((id) => blocked.has(id))).toBe(false);
    }
  });
});

describe("scope balance in pool sets", () => {
  it("spreads local questions evenly, so no set is all-Swedish", () => {
    const bank = loadBank([...scoped(70, 26, "A"), ...scoped(50, 14, "B")]);
    const sets = poolSets(bank);
    expect(sets).toHaveLength(12);
    expect(new Set(sets.flatMap((s) => s.questionIds)).size).toBe(120);
    for (const set of sets) {
      expect(localCount(bank, set.questionIds)).toBeGreaterThanOrEqual(3);
      expect(localCount(bank, set.questionIds)).toBeLessThanOrEqual(4);
    }
  });

  it("caps local questions at half a set even in a mostly local bank", () => {
    const bank = loadBank(scoped(100, 90));
    const sets = poolSets(bank);
    expect(sets).toHaveLength(10);
    // 10 global questions exist; the first sets get them and no set exceeds 5 local until they run out.
    expect(sets.every((set) => set.questionIds.length === POOL_SET_SIZE)).toBe(true);
    expect(new Set(sets.flatMap((s) => s.questionIds)).size).toBe(100);
  });

  it("keeps the real bank's sets mixed", () => {
    const sets = poolSets(bankSv);
    const scopedBank = bankSv.all.some((q) => q.scope);
    for (const set of sets) {
      const locals = localCount(bankSv, set.questionIds);
      expect(locals).toBeLessThanOrEqual(scopedBank ? 5 : 0);
    }
    if (scopedBank) expect(sets.filter((set) => localCount(bankSv, set.questionIds) >= 2).length).toBeGreaterThan(sets.length * 0.9);
  });

  it("skips a set that contains a quarantined question", () => {
    const bank = loadBank(scoped(40, 10));
    const sets = poolSets(bank);
    const blocked = new Set([sets[0]!.questionIds[4]!]);
    expect(nextPoolSet(sets, { played: new Set(), blocked })?.id).toBe("s002");
    expect(nextPoolSet(sets, { played: new Set(["s002"]), blocked })?.id).toBe("s003");
    expect(nextPoolSet(sets, { played: new Set() })?.id).toBe("s001");
  });
});

describe("category sets", () => {
  const bank = loadBank([...scoped(47, 12, "Djur och natur"), ...scoped(30, 30, "Samhälle"), ...scoped(8, 0, "Språk")]);
  const catalog = poolCatalog(bank);

  it("builds each category's own full sets, deterministically", () => {
    const sets = categoryPoolSets(bank, "Djur och natur");
    expect(sets.map((s) => s.id)).toEqual(["djur-och-natur-001", "djur-och-natur-002", "djur-och-natur-003", "djur-och-natur-004"]);
    expect(sets.every((s) => s.category === "Djur och natur" && s.questionIds.length === POOL_SET_SIZE)).toBe(true);
    expect(sets.flatMap((s) => s.questionIds).every((id) => bank.byId.get(id)!.category === "Djur och natur")).toBe(true);
    expect(new Set(sets.flatMap((s) => s.questionIds)).size).toBe(40);
    expect(categoryPoolSets(bank, "Djur och natur")).toEqual(sets);
    expect(categoryPoolSets(bank, "Språk")).toEqual([]); // fewer than ten questions: no set yet
    expect(categorySlug("Mat och dryck")).toBe("mat-och-dryck");
    expect(categorySlug("Samhälle")).toBe("samhalle");
  });

  it("keeps the scope mix where the category allows it", () => {
    for (const set of categoryPoolSets(bank, "Djur och natur")) expect(localCount(bank, set.questionIds)).toBe(3);
    // An all-Swedish category still gets its sets.
    expect(categoryPoolSets(bank, "Samhälle")).toHaveLength(3);
  });

  it("never lets mixed and category sets share an id", () => {
    const ids = [...catalog.mixed, ...[...catalog.categories.values()].flat()].map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(catalog.byId.size).toBe(ids.length);
    expect(catalog.mixed.every((s) => s.category === null)).toBe(true);
  });

  it("hands out the set with the fewest seen questions, a begun set first", () => {
    const sets = catalog.categories.get("Djur och natur")!;
    const seen = new Set([...sets[0]!.questionIds.slice(0, 4), ...sets[1]!.questionIds.slice(0, 1), ...sets[2]!.questionIds.slice(0, 1)]);
    expect(nextPoolSet(sets, { played: new Set(), seen })?.id).toBe("djur-och-natur-004");
    expect(nextPoolSet(sets, { played: new Set(["djur-och-natur-004"]), seen })?.id).toBe("djur-och-natur-002"); // tie: lowest number
    expect(nextPoolSet(sets, { played: new Set(), seen, started: new Set(["djur-och-natur-001"]) })?.id).toBe("djur-och-natur-001");
    expect(nextPoolSet(sets, { played: new Set(["djur-och-natur-001"]), started: new Set(["djur-och-natur-001"]) })?.id).toBe("djur-och-natur-002");
  });

  it("plans the next set per category and reports when a category is finished", () => {
    const none = () => 0;
    expect(planNextSet(catalog, null, { played: new Set() }, none)).toMatchObject({ category: null, setsTotal: 8, setsPlayed: 0, ticket: { setId: "s001", category: null } });
    const first = planNextSet(catalog, "Samhälle", { played: new Set(["s001"]) }, none);
    expect(first).toMatchObject({ category: "Samhälle", setsTotal: 3, setsPlayed: 0, ticket: { setId: "samhalle-001", number: 1, category: "Samhälle", questionCount: 10 } });

    const run = newPoolRun(catalog.byId.get("samhalle-001")!, "u");
    expect(planNextSet(catalog, "Samhälle", { played: new Set() }, () => answeredCount(run)).ticket?.answered).toBe(0);

    const all = new Set(catalog.categories.get("Samhälle")!.map((s) => s.id));
    expect(planNextSet(catalog, "Samhälle", { played: all }, none)).toMatchObject({ ticket: null, setsPlayed: 3, setsTotal: 3 });
    expect(planNextSet(catalog, "Språk", { played: new Set() }, none)).toMatchObject({ ticket: null, setsTotal: 0 });
    expect(() => planNextSet(catalog, "Finns inte", { played: new Set() }, none)).toThrow(/Unknown category/);
  });

  it("summarises progress for the picker", () => {
    const overview = poolOverview(catalog, new Set(["s001", "s002", "djur-och-natur-003"]));
    expect(overview.mixed).toEqual({ setsTotal: 8, setsPlayed: 2 });
    expect(overview.categories).toEqual([
      { category: "Djur och natur", setsTotal: 4, setsPlayed: 1 },
      { category: "Samhälle", setsTotal: 3, setsPlayed: 0 },
      { category: "Språk", setsTotal: 0, setsPlayed: 0 },
    ]);
  });

  it("gives every category of the real bank at least one set", () => {
    const real = poolCatalog(bankSv);
    for (const [category, sets] of real.categories) expect(sets.length, category).toBeGreaterThanOrEqual(1);
  });
});
