import { describe, expect, it } from "vitest";
import { CATEGORIES, LEGACY_CATEGORIES, MIXED_CATEGORY } from "@whoswiser/shared";
import { subjectIcon } from "../src/ui/subjects";
import { ids } from "../src/ui/topic-posters.json";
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

const source = (name: string) => subjectIcon(name).props.children[0].props.style;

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

  it("uses a distinct crop of one WebP sheet for each category, mixed and unknown", () => {
    expect(ids).toEqual(Object.keys(__TOPIC_PACK__.ranges).sort());
    const images = ids.map(source);
    expect(new Set(images.map(image => image.backgroundImage)).size).toBe(1);
    expect(images[0].backgroundImage).toContain("topic-posters.webp");
    expect(new Set(images.map(image => image.backgroundPosition)).size).toBe(ids.length);
  });

  it("maps game labels and legacy names to the same artwork as the landing page", () => {
    for (const { id, sv } of CATEGORIES) expect(source(sv)).toBe(source(id));
    for (const [name, id] of Object.entries(LEGACY_CATEGORIES)) expect(source(name)).toBe(source(id));
    expect(source(MIXED_CATEGORY)).toBe(source("mixed"));
    expect(source("<img>")).toBe(source("unknown"));
    expect(source("../geografi")).toBe(source("unknown"));
  });

  it("keeps the adjacent text as the accessible name and reserves space before decoding", () => {
    expect(config.globalCss?.[".subject-icon"]).toMatchObject({ width: expect.any(String), height: expect.any(String) });
    expect(subjectIcon("Musik")).toMatchObject({
      type: "i", props: { className: "subject-icon", "aria-hidden": "true" },
    });
  });
});
