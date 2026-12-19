import { describe, expect, it } from "vitest";
import { CATEGORIES, LEGACY_CATEGORIES } from "@whoswiser/shared";
import { bankSv } from "@whoswiser/shared/bank";
import { MIXED_COLOR } from "../src/screens/pool";
import { CATEGORY_COLORS, categoryColor } from "../src/ui/theme";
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

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
/** WCAG 2 contrast ratio of white text on the colour. */
const contrastWithWhite = (hex: string) => {
  const [r, g, b] = channels(hex) as [number, number, number];
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
};
const oklab = (hex: string) => {
  const [r, g, b] = channels(hex) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
/** Perceptual distance (OKLab ΔE). About 0.02 is just noticeable; the palette keeps well above that. */
const distance = (a: string, b: string) => Math.hypot(...oklab(a).map((v, i) => v - oklab(b)[i]!));

describe("category colours", () => {
  it("gives every category in the taxonomy its own colour", () => {
    expect(Object.keys(CATEGORY_COLORS).sort()).toEqual(CATEGORIES.map((c) => c.id).sort());
    for (const colour of Object.values(CATEGORY_COLORS)) expect(colour).toMatch(/^#[0-9a-f]{6}$/);
    expect(new Set(Object.values(CATEGORY_COLORS)).size).toBe(CATEGORIES.length);
    for (const category of CATEGORIES) {
      expect(categoryColor(category.sv)).toBe(CATEGORY_COLORS[category.id]);
      expect(categoryColor(category.id)).toBe(CATEGORY_COLORS[category.id]);
    }
  });

  it.each(CATEGORIES.map((c) => [c.sv, CATEGORY_COLORS[c.id]] as const))("%s carries white text at 4.5:1 or better", (_, colour) => {
    expect(contrastWithWhite(colour)).toBeGreaterThanOrEqual(4.5);
  });

  it("measures contrast the WCAG way", () => {
    expect(contrastWithWhite("#000000")).toBeCloseTo(21, 5);
    expect(contrastWithWhite("#ffffff")).toBeCloseTo(1, 5);
    expect(contrastWithWhite("#767676")).toBeCloseTo(4.54, 2);
  });

  it("keeps every pair of colours apart, and picker neighbours further apart", () => {
    const colours = Object.entries(CATEGORY_COLORS);
    for (const [i, [a, colourA]] of colours.entries())
      for (const [b, colourB] of colours.slice(i + 1)) expect(distance(colourA, colourB), `${a} / ${b}`).toBeGreaterThanOrEqual(0.06);
    // The picker lists the categories alphabetically in two columns: next in the row, and the tile below.
    const picker = CATEGORIES.map((c) => c.sv).sort((a, b) => a.localeCompare(b, "sv"));
    picker.forEach((name, i) => {
      const beside = i % 2 === 0 ? picker[i + 1] : undefined;
      for (const other of [beside, picker[i + 2]]) if (other) expect(distance(categoryColor(name), categoryColor(other)), `${name} / ${other}`).toBeGreaterThanOrEqual(0.09);
    });
    // "Blandat" sits above the grid in its own colour.
    for (const [id, colour] of colours) expect(distance(colour, MIXED_COLOR), id).toBeGreaterThanOrEqual(0.08);
  });

  it("gives every category in the bank a chosen colour, not the hash fallback", () => {
    expect(bankSv.categories.filter((category) => !CATEGORIES.some((c) => c.sv === category))).toEqual([]);
  });

  it("colours older category names like the category that replaced them", () => {
    for (const [name, id] of Object.entries(LEGACY_CATEGORIES)) expect(categoryColor(name)).toBe(CATEGORY_COLORS[id]);
    expect(categoryColor("Sport och spel")).toBe(categoryColor("Sport"));
  });

  it("still colours a category it has never heard of", () => {
    expect(categoryColor("Helt nytt ämne")).toMatch(/^#[0-9a-f]{6}$/);
    expect(categoryColor("Helt nytt ämne")).toBe(categoryColor("Helt nytt ämne"));
  });
});
