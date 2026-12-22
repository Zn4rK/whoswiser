import { describe, expect, it } from "vitest";
import { bankSv } from "../src/bank";
import { categoryLabel } from "../src/categories";
import { compatible, conflicts } from "../src/conflicts";
import { growInternationalLayout } from "../src/international";
import { createLibrary, type Translation } from "../src/language";
import { catalogEn, catalogSv, retired } from "../src/pools";
import { loadBank } from "../src/questions";
import counts from "../src/questions/counts.en.json";
import layout from "../src/questions/pool-layout.en.json";
import { createRng } from "../src/rng";
import { advanceRoom, createRoom, joinRoom, voteRoom } from "../src/room";
import { growPoolLayout, layoutCatalog, poolCatalog, selectRound } from "../src/select";
import { existsEverywhere, internationalBank, translations } from "../src/translations";
import { makeBank } from "./helpers";

it("requires both a usable translation and an international question", () => {
  const rows = makeBank(1, 7).all;
  const bank = loadBank(rows.map((q, i) => ({
    ...q, scope: ["global", "nordic", "se", "global", "global", "global", undefined][i],
    english_ok: i !== 3,
  })));
  const texts = new Map<string, Translation>(rows.slice(0, 5).map((q, i) => [q.id, {
    topic: "English", question: "English?", options: q.options, lookupOnly: i === 4,
  }]));
  texts.set(rows[6]!.id, texts.get(rows[0]!.id)!);
  const library = createLibrary(bank, { en: texts });
  expect(library.sharedBank(["sv", "en"]).all.map(q => q.id)).toEqual(["c0q0"]);
  expect(library.bankIn("en").all).toEqual(library.sharedBank(["en", "sv"]).all);
  expect(library.sharedBank(["sv"]).all).toHaveLength(7);
  expect(library.bankIn("en").byId.get("c0q4")?.topic).toBe("English");
  expect(categoryLabel("Blandat", "en")).toBe("Mixed");
  expect(categoryLabel("natur-och-vader", "en")).toBe("Nature and weather");
});

it("keeps local Swedish knowledge out even when the question has been translated", () => {
  for (const id of ["barb-0522", "barc-0103", "barc-0211", "bara-0107", "bard-0052"]) {
    expect(translations.en!.has(id)).toBe(true);
    expect(existsEverywhere(id)).toBe(false);
  }
  expect(internationalBank.all.every(q => q.scope === "global")).toBe(true);
  const prompts = internationalBank.all.map(q => translations.en!.get(q.id)!.question.toLowerCase());
  expect(new Set(prompts).size).toBe(prompts.length);
  expect(Object.fromEntries([...internationalBank.byCategory].map(([k, v]) => [k, v.length]))).toEqual(counts);
  expect(Object.keys(counts)).toHaveLength(24);
  expect(growInternationalLayout(internationalBank, catalogSv, layout)).toEqual(layout);
});

describe("one-way avoid_with", () => {
  const rows = makeBank(2, 20).all;
  const bank = loadBank(rows.map((row, i) => i % 2 === 0 ? { ...row, avoid_with: [rows[i+1]!.id] } : row));
  const graph = conflicts(bank.all);
  const none = { seen: new Set<string>(), used: new Set<string>() };
  it("honours a previous round even after the player changes language", () => {
    const translated = new Map(bank.all.slice(1).map(q => [q.id, q]));
    const shared = createLibrary(bank, { en: translated }).sharedBank(["sv", "en"]);
    const first = new Set(["c0q0"]);
    for (let seed = 0; seed < 30; seed++) {
      expect(selectRound(shared, "Cat 0", { ...none, used: first }, createRng(seed), 9)).not.toContain("c0q1");
    }
  });
  it("blocks either order across seen, fresh and previous rounds", () => {
    for (let seed = 0; seed < 30; seed++) {
      const first = selectRound(bank, "Cat 0", { ...none, seen: new Set(["c0q1"]) }, createRng(seed), 8);
      const second = selectRound(bank, "Cat 0", { ...none, used: new Set(first) }, createRng(seed), 8);
      expect(compatible(graph, [...first, ...second])).toBe(true);
      for (const id of first) expect([...first, ...second]).not.toContain("c0q" + (Number(id.slice(3)) ^ 1));
    }
  });
  it("also covers voted categories, the mixed top-up and the default TV draw", () => {
    for (let seed = 0; seed < 15; seed++) {
      const rng = createRng(seed);
      const room = createRoom("ABC234", "host", bank, new Set(), rng, 0);
      const ids = () => room.questions.map(q => q.id!);
      expect(compatible(graph, ids())).toBe(true);
      joinRoom(room, "guest", "Sam");
      voteRoom(room, "guest", { categories: ["Cat 0"], count: 15 });
      advanceRoom(room, "host", -1, 1, { bank, rng });
      expect(ids()).toHaveLength(15);
      expect(compatible(graph, ids())).toBe(true);
      expect(new Set(ids()).size).toBe(15);
    }
  });
  it("keeps conflicting old set numbers reserved and repairs newly dealt sets", () => {
    const sparse = loadBank(rows.map((row, i) => i === 0 ? { ...row, avoid_with: ["c0q1"] } : row));
    const old = { mixed: [rows.slice(0, 10).map(q => q.id)], categories: {} };
    const next = growPoolLayout(sparse, old);
    expect(next.mixed[0]).toEqual(old.mixed[0]);
    const offered = layoutCatalog(sparse, next);
    expect(offered.byId.has("s001")).toBe(false);
    expect(offered.mixed).toHaveLength(4);
    for (const catalog of [offered, poolCatalog(sparse)]) {
      for (const set of catalog.byId.values()) {
        expect(set.questionIds.includes("c0q0") && set.questionIds.includes("c0q1")).toBe(false);
      }
    }
  });
});

it("checks every shipped set in both languages against the original directed hints", () => {
  const graph = conflicts(bankSv.all);
  expect(graph.size).toBeGreaterThan(100);
  for (const set of retired) expect(set.questionIds.every(id => bankSv.byId.has(id)) && compatible(graph, set.questionIds)).toBe(false);
  for (const catalog of [catalogSv, catalogEn]) {
    const all = [catalog.mixed, ...catalog.categories.values()];
    expect(all.length).toBe(25);
    for (const sets of all) {
      expect(new Set(sets.map(set => set.number)).size).toBe(sets.length);
      const ids = sets.flatMap(set => set.questionIds);
      expect(new Set(ids).size).toBe(ids.length);
      expect(sets.length).toBeGreaterThan(10);
      expect(sets.filter(set => set.questionIds.length !== 10 || !compatible(graph, set.questionIds))).toEqual([]);
      if (catalog === catalogEn) expect(ids.every(existsEverywhere)).toBe(true);
    }
  }
});
