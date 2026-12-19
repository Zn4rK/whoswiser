import { describe, expect, it } from "vitest";
import { CATEGORIES, LEGACY_CATEGORIES } from "@whoswiser/shared";
import { subjectGlyph } from "../src/ui/subjects";

describe("category icons", () => {
  it("uses a unique glyph per category, with separate mixed and unknown symbols", () => {
    const glyphs = CATEGORIES.map(({ id }) => subjectGlyph(id));
    expect(new Set([...glyphs, subjectGlyph("Blandat"), subjectGlyph("Nytt")]).size).toBe(CATEGORIES.length + 2);
    for (const { id, sv } of CATEGORIES) expect(subjectGlyph(sv)).toEqual(subjectGlyph(id));
    for (const [name, id] of Object.entries(LEGACY_CATEGORIES)) expect(subjectGlyph(name)).toEqual(subjectGlyph(id));
    expect(subjectGlyph("<img>")).toBe(subjectGlyph("Nytt"));
  });
});
