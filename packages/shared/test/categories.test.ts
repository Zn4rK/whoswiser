import { describe, expect, it, vi } from "vitest";
import taxonomy from "../../../questions/taxonomy.json";
import { bankSv } from "../src/bank";
import { CATEGORIES, canonicalCategory, categoryIdOf, categorySlug, findCategory, LEGACY_CATEGORIES } from "../src/categories";
import { POOL_SET_SIZE } from "../src/config";
import { GameError } from "../src/errors";
import { planNextSet } from "../src/pool";
import { buildProfile } from "../src/profile";
import { loadBank, QuestionSchema, type Question } from "../src/questions";
import { poolCatalog } from "../src/select";
import rawBank from "../src/questions/bank.sv.json";
import { TAXONOMY_VERSION } from "../src/taxonomy";

const questions = (category: string, count: number, prefix = category): Question[] =>
  Array.from({ length: count }, (_, i) => ({ id: `${prefix}-${i}`, topic: "T", question: `Q${i}?`, options: ["a", "b", "c", "d"], answer: 0, category, difficulty: 1 as const }));

describe("the category list", () => {
  it("is the same list as questions/taxonomy.json (run `npm run categories` after changing it)", () => {
    expect(TAXONOMY_VERSION).toBe(taxonomy.version);
    expect(CATEGORIES).toEqual(taxonomy.categories.map(({ id, sv, en }) => ({ id, sv, en })));
  });

  it("has unique ids and names, and every id is the slug of its Swedish name", () => {
    expect(CATEGORIES.length).toBeGreaterThanOrEqual(24);
    expect(new Set(CATEGORIES.map((c) => c.id)).size).toBe(CATEGORIES.length);
    expect(new Set(CATEGORIES.map((c) => c.sv)).size).toBe(CATEGORIES.length);
    for (const category of CATEGORIES) {
      expect(category.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(categorySlug(category.sv)).toBe(category.id);
      expect(category.id).not.toMatch(/^s\d*$/); // "s001" is a mixed set
    }
  });

  it("finds a category by Swedish name, id or an older name", () => {
    expect(findCategory("Natur och väder")?.id).toBe("natur-och-vader");
    expect(findCategory("natur-och-vader")?.sv).toBe("Natur och väder");
    expect(findCategory("Blandat")).toBeUndefined();
    expect(canonicalCategory("Helt nytt ämne")).toBe("Helt nytt ämne");
    expect(categoryIdOf("Helt nytt ämne")).toBe("helt-nytt-amne");
    expect(categoryIdOf("Flaggor och huvudstäder")).toBe("flaggor-och-huvudstader");
  });

  it("maps every older name to a category that exists", () => {
    for (const name of ["Djur och natur", "Språk", "Konst och kultur", "Film och tv", "Film & TV", "Sport och spel", "Samhälle"]) {
      expect(LEGACY_CATEGORIES[name], name).toBeDefined();
      expect(CATEGORIES.map((c) => c.sv)).toContain(canonicalCategory(name));
    }
    expect(canonicalCategory("Språk")).toBe("Språk och ord");
    expect(canonicalCategory("Film & TV")).toBe("Film");
  });

  it("the active bank uses only categories from the taxonomy", () => {
    const names = new Set(CATEGORIES.map((c) => c.sv));
    expect(bankSv.categories.filter((category) => !names.has(category))).toEqual([]);
  });
});

describe("older category names in data", () => {
  it("loads a bank with old names under the current ones", () => {
    const bank = loadBank([...questions("Film och tv", 6, "a"), ...questions("Film & TV", 6, "b"), ...questions("Film", 6, "c"), ...questions("Samhälle", 12, "d")]);
    expect(bank.categories).toEqual(["Film", "Vardag och traditioner"]);
    expect(bank.all.filter((q) => q.category === "Film")).toHaveLength(18);
  });

  it("names category sets after the category id, and accepts name, id or old name", () => {
    const bank = loadBank([...questions("Natur och väder", POOL_SET_SIZE * 2), ...questions("Tv-serier", POOL_SET_SIZE), ...questions("Eget ämne", POOL_SET_SIZE), ...questions("Samhälle", POOL_SET_SIZE)]);
    const catalog = poolCatalog(bank);
    const ids = (category: string) => catalog.categories.get(category)!.map((set) => set.id);
    expect(ids("Natur och väder")).toEqual(["natur-och-vader-001", "natur-och-vader-002"]);
    expect(ids("Tv-serier")).toEqual(["tv-serier-001"]);
    expect(ids("Eget ämne")).toEqual(["eget-amne-001"]);
    const none = { played: new Set<string>() };
    for (const asked of ["Vardag och traditioner", "vardag-och-traditioner", "Samhälle"])
      expect(planNextSet(catalog, asked, none, () => 0)).toMatchObject({ category: "Vardag och traditioner", ticket: { setId: "vardag-och-traditioner-001", category: "Vardag och traditioner" } });
    expect(() => planNextSet(catalog, "Finns inte", none, () => 0)).toThrow(GameError);
  });

  it("gives every taxonomy category its own set ids in a full bank", () => {
    const bank = loadBank(CATEGORIES.flatMap((category) => questions(category.sv, POOL_SET_SIZE, category.id)));
    const catalog = poolCatalog(bank);
    expect(catalog.categories.size).toBe(CATEGORIES.length);
    for (const category of CATEGORIES) expect(catalog.categories.get(category.sv)!.map((set) => set.id)).toEqual([`${category.id}-001`]);
    expect(catalog.byId.size).toBe(CATEGORIES.length * 2); // one mixed set per ten questions, too
  });

  it("counts answers saved under an old name towards the category that replaced it", () => {
    const view = buildProfile(
      "Alex",
      ["Djur", "Sport"],
      [
        { category: "Djur och natur", theta: 1, answers: 6, correct: 5, totalMs: 30_000 },
        { category: "Djur", theta: 0, answers: 2, correct: 1, totalMs: 10_000 },
      ],
      { local: { answered: 0, correct: 0 }, global: { answered: 8, correct: 6 } },
      {},
      false,
    );
    expect(view.categories[0]).toMatchObject({ category: "Djur", answered: 8, correct: 6, avgMs: 5000 });
    expect(view.answered).toBe(8);
  });
});

describe("loading a big bank", () => {
  it("reads the shipped questions the quick way with the schema's own result", () => {
    const rows = rawBank as unknown[];
    const viaSchema = rows.map((row) => QuestionSchema.parse(row));
    expect(bankSv.all).toStrictEqual(viaSchema);
    // Every shipped row takes the quick path: none needs the schema to be let in.
    const strict = vi.spyOn(QuestionSchema, "safeParse");
    loadBank(rows);
    expect(strict).not.toHaveBeenCalled();
    loadBank([{ ...(rows[0] as object), evidence: "E" }]); // editorial data is the schema's business
    expect(strict).toHaveBeenCalled();
    strict.mockRestore();
  });

  it("still rejects what the schema rejects, and accepts what only the schema understands", () => {
    const ok = { id: "a", topic: "T", question: "Q?", options: ["1", "2", "3", "4"], answer: 0, category: "Sport och spel", difficulty: 1 };
    for (const bad of [{ answer: 4 }, { answer: 1.5 }, { difficulty: 0 }, { options: ["1", "2", "3"] }, { options: ["1", "2", "3", ""] }, { id: "" }, { scope: "eu" }, { explanation: null }, { source: { title: "T", url: "inte en länk" } }, { source: { title: "", url: "https://sv.wikipedia.org/wiki/A" } }, { category: 7 }])
      expect(() => loadBank([{ ...ok, ...bad }]), JSON.stringify(bad)).toThrow();
    expect(() => loadBank([])).toThrow();
    expect(() => loadBank({})).toThrow();
    expect(() => loadBank([ok, ok])).toThrow(/Duplicate question id/);
    const rich = { ...ok, evidence: "E", answer_aliases: ["x"], tags: ["t"], scope: "se", english_ok: false, source: { title: "T", url: "http://127.0.0.1:8080/a", qid: "Q1" } };
    const [question] = loadBank([rich]).all;
    expect(question).toStrictEqual(QuestionSchema.parse(rich));
    expect(question).toMatchObject({ category: "Sport", evidence: "E", source: { title: "T", url: "http://127.0.0.1:8080/a" } });
    expect(question).not.toHaveProperty("tags");
    expect(question!.source).not.toHaveProperty("qid");
  });

  it("indexes the questions by category", () => {
    expect([...bankSv.byCategory.keys()].sort((a, b) => a.localeCompare(b, "sv"))).toEqual(bankSv.categories);
    expect([...bankSv.byCategory.values()].reduce((sum, group) => sum + group.length, 0)).toBe(bankSv.all.length);
    for (const [category, group] of bankSv.byCategory) expect(group.every((q) => q.category === category)).toBe(true);
  });
});

describe("the shipped bank", () => {
  it("carries only fields the app reads", () => {
    const known = new Set(Object.keys(QuestionSchema.shape));
    const editorial = ["evidence", "answer_aliases", "tags", "region", "era", "answer_type", "translation_note", "english_ok", "checks", "origin", "status", "answer_wiki", "answer_qid", "lang", "category_id"];
    const keys = new Set((rawBank as Record<string, unknown>[]).flatMap((row) => Object.keys(row)));
    expect([...keys].filter((key) => !known.has(key))).toEqual([]);
    expect([...keys].filter((key) => editorial.includes(key))).toEqual([]);
    for (const row of rawBank as { source?: Record<string, unknown> }[]) if (row.source) expect(Object.keys(row.source).sort()).toEqual(["title", "url"]);
  });
});
