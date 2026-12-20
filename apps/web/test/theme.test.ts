import { describe, expect, it } from "vitest";
import { CATEGORIES, LEGACY_CATEGORIES, MIXED_CATEGORY } from "@whoswiser/shared";
import { subjectIcon } from "../src/ui/subjects";
import config from "../panda.config";

declare const __TOPIC_PACK__: { url: string; ranges: Record<string, [number, number]> };

it("keeps landing and room animations under the same motion preference", () => {
  const animations = config.globalCss?.["@media (prefers-reduced-motion: no-preference)"];
  expect(animations).toMatchObject({
    ".tv-example.shown .sample-hit svg": { animation: expect.stringContaining("answer-hit") },
    ".sofa-timer.urgent::before": { animation: expect.stringContaining("clock-pulse") },
    ".sofa-board li[data-step]": { animation: expect.stringContaining("podium-rise") },
    ".sofa-option.right b": { animation: expect.stringContaining("answer-hit") },
  });
});

const source = (name: string): string => subjectIcon(name).props.src;

describe("category icons", () => {
  it("includes each topic exactly once in one versioned model pack", () => {
    const ids = [...CATEGORIES.map(({ id }) => id), "mixed", "unknown"].sort();
    const { url, ranges } = __TOPIC_PACK__;
    expect(url).toMatch(/^\/assets\/topics-[a-f0-9]{12}\.bin$/);
    expect(Object.keys(ranges).sort()).toEqual(ids);
    let offset = 0;
    for (const id of ids) {
      const [start, end] = ranges[id]!;
      expect(start).toBe(offset);
      expect(end).toBeGreaterThan(start + 32);
      expect(end % 4).toBe(0);
      offset = end;
    }
  });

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
