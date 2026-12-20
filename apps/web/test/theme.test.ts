import { describe, expect, it } from "vitest";
import { CATEGORIES, LEGACY_CATEGORIES, MIXED_CATEGORY } from "@whoswiser/shared";
import { subjectIcon } from "../src/ui/subjects";

const source = (name: string): string => subjectIcon(name).props.src;

describe("category icons", () => {
  it("bundles a distinct 64-unit SVG for every category, mixed and unknown", () => {
    const ids = [...CATEGORIES.map(({ id }) => id), "mixed", "unknown"];
    const images = ids.map(id => {
      const url = source(id);
      expect(url, id).toMatch(/^data:image\/svg\+xml(?:;base64)?,/);
      const data = url.slice(url.indexOf(",") + 1);
      const svg = url.includes(";base64,") ? atob(data) : decodeURIComponent(data);
      expect(svg, id).toMatch(/<svg\b[^>]*\bviewBox=["']0 0 64 64["']/);
      return svg;
    });
    expect(new Set(images).size).toBe(ids.length);
  });

  it("maps game labels and legacy names to the same artwork as the landing page", () => {
    for (const { id, sv } of CATEGORIES) expect(source(sv)).toBe(source(id));
    for (const [name, id] of Object.entries(LEGACY_CATEGORIES)) expect(source(name)).toBe(source(id));
    expect(source(MIXED_CATEGORY)).toBe(source("mixed"));
    expect(source("<img>")).toBe(source("unknown"));
    expect(source("../geografi")).toBe(source("unknown"));
  });

  it("keeps the adjacent text as the accessible name and reserves space before decoding", () => {
    expect(subjectIcon("Musik")).toMatchObject({
      type: "img", props: { alt: "", "aria-hidden": "true", width: 64, height: 64, draggable: false },
    });
  });
});
