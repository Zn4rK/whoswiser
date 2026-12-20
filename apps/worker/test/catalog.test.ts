import { expect, it } from "vitest";
import { poolCatalog } from "@whoswiser/shared";
import { bankSv as source } from "@whoswiser/shared/bank";
import { bankSv, catalog } from "../src/catalog";

it("keeps every question and existing pool ticket identical after packing", () => {
  expect(bankSv.byId.get("toString")).toBeUndefined();
  expect(bankSv.byId.has("__proto__")).toBe(false);
  expect(bankSv.categories).toEqual(source.categories);
  // Compare serialized copies to avoid a deep diff of the entire bank on failure.
  expect(JSON.stringify([...catalog.byId]) === JSON.stringify([...poolCatalog(source).byId])).toBe(true);
  expect(JSON.stringify(source.all.map(q => bankSv.byId.get(q.id))) === JSON.stringify(source.all)).toBe(true);
  expect(JSON.stringify(bankSv.all) === JSON.stringify(source.all)).toBe(true);
  for (const category of source.categories) {
    expect(JSON.stringify(bankSv.byCategory.get(category)) === JSON.stringify(source.byCategory.get(category))).toBe(true);
  }
});
