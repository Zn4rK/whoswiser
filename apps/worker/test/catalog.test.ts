import { expect, it } from "vitest";
import { ALL_LANGUAGES, translate, type Bank } from "@whoswiser/shared";
import { bankSv as source } from "@whoswiser/shared/bank";
import { catalogEn, catalogSv, retired } from "@whoswiser/shared/pools";
import { existsEverywhere, translations } from "@whoswiser/shared/translations";
import { bankIn, bankSv, catalog, catalogIn, lookupSet, sharedBank } from "../src/catalog";

const info = ({ id, category, difficulty, scope, avoid_with }: Bank["all"][number]) => [id, category, difficulty, scope, avoid_with];

it("keeps every question and existing pool ticket identical after packing", () => {
  expect(bankSv.byId.get("toString")).toBeUndefined();
  expect(bankSv.byId.has("__proto__")).toBe(false);
  expect(bankSv.categories).toEqual(source.categories);
  // Compare serialized copies to avoid a deep diff of the entire bank on failure.
  expect(JSON.stringify([...catalog.byId]) === JSON.stringify([...catalogSv.byId])).toBe(true);
  expect(JSON.stringify(source.all.map(q => bankSv.byId.get(q.id))) === JSON.stringify(source.all)).toBe(true);
  expect(JSON.stringify(bankSv.all.map(info)) === JSON.stringify(source.all.map(info))).toBe(true);
  for (const category of source.categories) {
    expect(JSON.stringify(bankSv.byCategory.get(category)!.map(info)) === JSON.stringify(source.byCategory.get(category)!.map(info))).toBe(true);
  }
});

it("packs every translation next to its question", () => {
  for (const language of ALL_LANGUAGES.filter((language) => language !== "sv")) {
    const texts = translations[language]!;
    const bank = bankIn(language);
    expect(bank.all.map(q => q.id)).toEqual(source.all.filter(q => existsEverywhere(q.id)).map(q => q.id));
    const expected = source.all.map((q) => translate(q, texts.get(q.id)));
    expect(JSON.stringify(source.all.map((q) => bank.byId.get(q.id))) === JSON.stringify(expected)).toBe(true);
    for (const set of catalogIn(language).byId.values()) {
      expect(set.questionIds.every((id) => texts.has(id)), set.id).toBe(true);
      expect(lookupSet(set.id, language)).toBe(set);
    }
    // Enough to play: every category has sets in every language.
    for (const [category, sets] of catalogIn(language).categories) expect(sets.length, `${language} ${category}`).toBeGreaterThan(10);
  }
  expect(sharedBank(ALL_LANGUAGES).all.every((q) => existsEverywhere(q.id))).toBe(true);
});


it("preserves rankings and never offers a retired set", () => {
  const packed = catalogIn("en");
  expect(JSON.stringify([...packed.byId]) === JSON.stringify([...catalogEn.byId])).toBe(true);
  const active = new Set(bankSv.all.map(q => q.id));
  const old = retired.flatMap(s => s.questionIds).find(id => !active.has(id))!;
  expect(old).toBeDefined();
  expect(bankSv.byId.get(old)?.id).toBe(old);
  expect(bankIn("en").byId.get(old)?.id).toBe(old);
  for (const set of retired) {
    expect(lookupSet(set.id)).toEqual(set);
    expect(catalogIn("sv").byId.has(set.id)).toBe(false);
    expect(packed.byId.has(set.id)).toBe(false);
  }
  expect(packed.mixed.some(set => catalog.byId.get(set.id)?.questionIds === set.questionIds)).toBe(true);
  expect(packed.mixed.some(set => set.id.startsWith("en-"))).toBe(true);
});
