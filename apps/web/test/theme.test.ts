import { describe, expect, it } from "vitest";
import { bankSv } from "@klokduell/shared/bank";
import { CATEGORY_COLORS, categoryColor } from "../src/ui/theme";

describe("category colours", () => {
  it("gives every category in the bank its own chosen colour, not the hash fallback", () => {
    const missing = bankSv.categories.filter((category) => !(category in CATEGORY_COLORS));
    expect(missing).toEqual([]);
    const colours = bankSv.categories.map(categoryColor);
    expect(new Set(colours).size).toBe(colours.length);
  });

  it("still colours a category it has never heard of", () => {
    expect(categoryColor("Helt nytt ämne")).toMatch(/^#[0-9a-f]{6}$/);
  });
});
