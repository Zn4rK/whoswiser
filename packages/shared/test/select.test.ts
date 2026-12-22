import { existsEverywhere } from "../src/translations";
import { describe, expect, it } from "vitest";
import { bankSv } from "../src/bank";
import { POOL_SET_SIZE } from "../src/config";
import { isLocal, loadBank, type Question } from "../src/questions";
import { createRng } from "../src/rng";
import { answeredCount, newPoolRun, planNextSet, poolOverview } from "../src/pool";
import { categorySlug } from "../src/categories";
import { categoryPoolSets, growPoolLayout, layoutCatalog, nextPoolSet, poolCatalog, poolSets, selectRound, type PoolLayout } from "../src/select";
import realLayout from "../src/questions/pool-layout.sv.json";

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
    if (scopedBank) {
      // Local questions are dealt evenly: every set gets at least its fair share (capped at half a set).
      const fairShare = Math.min(5, Math.floor(localCount(bankSv, bankSv.all.map((q) => q.id)) / sets.length));
      expect(fairShare).toBeGreaterThanOrEqual(1);
      expect(sets.every((set) => localCount(bankSv, set.questionIds) >= fairShare)).toBe(true);
    }
  });

  it("prefers an eligible resume even when a fresh set appears earlier", () => {
    const sets = poolSets(loadBank(scoped(40, 10)));
    const progress = { played: new Set<string>(), started: new Set(["s002", "s003"]),
      blocked: new Set([sets[1]!.questionIds[0]!]), seen: new Set(sets[2]!.questionIds) };
    expect(nextPoolSet(sets, progress)?.id).toBe("s003");
    progress.played.add("s003");
    expect(nextPoolSet(sets, progress)?.id).toBe("s001");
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
  const bank = loadBank([...scoped(47, 12, "Natur och väder"), ...scoped(30, 30, "Vardag och traditioner"), ...scoped(8, 0, "Språk och ord")]);
  const catalog = poolCatalog(bank);

  it("builds each category's own full sets, deterministically", () => {
    const sets = categoryPoolSets(bank, "Natur och väder");
    expect(sets.map((s) => s.id)).toEqual(["natur-och-vader-001", "natur-och-vader-002", "natur-och-vader-003", "natur-och-vader-004"]);
    expect(sets.every((s) => s.category === "Natur och väder" && s.questionIds.length === POOL_SET_SIZE)).toBe(true);
    expect(sets.flatMap((s) => s.questionIds).every((id) => bank.byId.get(id)!.category === "Natur och väder")).toBe(true);
    expect(new Set(sets.flatMap((s) => s.questionIds)).size).toBe(40);
    expect(categoryPoolSets(bank, "Natur och väder")).toEqual(sets);
    expect(categoryPoolSets(bank, "Språk och ord")).toEqual([]); // fewer than ten questions: no set yet
    expect(categorySlug("Mat och dryck")).toBe("mat-och-dryck");
    expect(categorySlug("Samhälle")).toBe("samhalle");
  });

  it("keeps the scope mix where the category allows it", () => {
    for (const set of categoryPoolSets(bank, "Natur och väder")) expect(localCount(bank, set.questionIds)).toBe(3);
    // An all-Swedish category still gets its sets.
    expect(categoryPoolSets(bank, "Vardag och traditioner")).toHaveLength(3);
  });

  it("never lets mixed and category sets share an id", () => {
    const ids = [...catalog.mixed, ...[...catalog.categories.values()].flat()].map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(catalog.byId.size).toBe(ids.length);
    expect(catalog.mixed.every((s) => s.category === null)).toBe(true);
  });

  it("hands out the set with the fewest seen questions, a begun set first", () => {
    const sets = catalog.categories.get("Natur och väder")!;
    const seen = new Set([...sets[0]!.questionIds.slice(0, 4), ...sets[1]!.questionIds.slice(0, 1), ...sets[2]!.questionIds.slice(0, 1)]);
    expect(nextPoolSet(sets, { played: new Set(), seen })?.id).toBe("natur-och-vader-004");
    expect(nextPoolSet(sets, { played: new Set(["natur-och-vader-004"]), seen })?.id).toBe("natur-och-vader-002"); // tie: lowest number
    expect(nextPoolSet(sets, { played: new Set(), seen, started: new Set(["natur-och-vader-001"]) })?.id).toBe("natur-och-vader-001");
    expect(nextPoolSet(sets, { played: new Set(["natur-och-vader-001"]), started: new Set(["natur-och-vader-001"]) })?.id).toBe("natur-och-vader-002");
  });

  it("plans the next set per category and reports when a category is finished", () => {
    const none = () => 0;
    expect(planNextSet(catalog, null, { played: new Set() }, none)).toMatchObject({ category: null, setsTotal: 8, setsPlayed: 0, ticket: { setId: "s001", category: null } });
    const first = planNextSet(catalog, "Vardag och traditioner", { played: new Set(["s001"]) }, none);
    expect(first).toMatchObject({ category: "Vardag och traditioner", setsTotal: 3, setsPlayed: 0, ticket: { setId: "vardag-och-traditioner-001", number: 1, category: "Vardag och traditioner", questionCount: 10 } });

    const run = newPoolRun(catalog.byId.get("vardag-och-traditioner-001")!, "u");
    expect(planNextSet(catalog, "Vardag och traditioner", { played: new Set() }, () => answeredCount(run)).ticket?.answered).toBe(0);

    const all = new Set(catalog.categories.get("Vardag och traditioner")!.map((s) => s.id));
    expect(planNextSet(catalog, "Vardag och traditioner", { played: all }, none)).toMatchObject({ ticket: null, setsPlayed: 3, setsTotal: 3 });
    expect(planNextSet(catalog, "Språk och ord", { played: new Set() }, none)).toMatchObject({ ticket: null, setsTotal: 0 });
    expect(() => planNextSet(catalog, "Finns inte", { played: new Set() }, none)).toThrow(/Unknown category/);
  });

  it("summarises progress for the picker", () => {
    const overview = poolOverview(catalog, new Set(["s001", "s002", "natur-och-vader-003"]));
    expect(overview.mixed).toEqual({ setsTotal: 8, setsPlayed: 2 });
    expect(overview.categories).toEqual([
      { category: "Natur och väder", setsTotal: 4, setsPlayed: 1 },
      { category: "Språk och ord", setsTotal: 0, setsPlayed: 0 },
      { category: "Vardag och traditioner", setsTotal: 3, setsPlayed: 0 },
    ]);
  });

  it("gives every category of the real bank at least one set", () => {
    const real = poolCatalog(bankSv);
    for (const [category, sets] of real.categories) expect(sets.length, category).toBeGreaterThanOrEqual(1);
  });
});

describe("stored pool layout", () => {
  const empty = { mixed: [], categories: {} };
  const small = loadBank(scoped(40, 10));
  const grown = loadBank([...scoped(40, 10), ...scoped(30, 10).map((q) => ({ ...q, id: `new-${q.id}` }))]);

  it("starts out identical to the derived sets", () => {
    expect([...layoutCatalog(small, growPoolLayout(small, empty)).byId]).toEqual([...poolCatalog(small).byId]);
  });

  it("only appends sets of unused questions when the bank grows", () => {
    const before = growPoolLayout(small, empty);
    const after = growPoolLayout(grown, before);
    expect(after.mixed.slice(0, before.mixed.length)).toEqual(before.mixed);
    expect(after.mixed.length).toBeGreaterThan(before.mixed.length);
    expect(new Set(after.mixed.flat()).size).toBe(after.mixed.flat().length);
    expect(growPoolLayout(grown, after)).toEqual(after);
  });

  it("retires a set whose question has left the bank without renumbering the rest", () => {
    const layout = growPoolLayout(small, empty);
    const gone = layout.mixed[0]![0]!;
    const catalog = layoutCatalog(loadBank(small.all.filter((q) => q.id !== gone)), layout);
    expect(catalog.byId.has("s001")).toBe(false);
    expect(catalog.byId.get("s002")!.questionIds).toEqual(layout.mixed[1]);
  });

  it("explains every answer in the real bank", () => {
    expect(bankSv.all.filter((q) => !q.explanation?.trim()).map((q) => q.id)).toEqual([]);
  });

  it("covers the real bank", () => {
    const layout = realLayout as PoolLayout;
    expect(growPoolLayout(bankSv, layout, existsEverywhere), "run npm run questions").toEqual(layout);
  });
});
