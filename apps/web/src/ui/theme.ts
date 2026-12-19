import { findCategory, hashSeed, type CategoryId } from "@whoswiser/shared";

/**
 * Stage colours, one per category in the taxonomy. Each category lights the question
 * screen in its own hue. All carry white text at 4.5:1 or better, and no two are close
 * enough to be mixed up side by side in the picker (test/theme.test.ts checks both).
 * A new category in the taxonomy fails the typecheck here until it has a colour.
 */
export const CATEGORY_COLORS: Record<CategoryId, string> = {
  geografi: "#1668dc",
  "flaggor-och-huvudstader": "#ba022f",
  historia: "#8b381d",
  "kungligheter-och-makthavare": "#84253f",
  vetenskap: "#6947e8",
  rymden: "#4d22a4",
  "teknik-och-uppfinningar": "#04596b",
  "kropp-och-knopp": "#926f0b",
  djur: "#16854b",
  "natur-och-vader": "#355f25",
  "sprak-och-ord": "#cf2f68",
  litteratur: "#9f329f",
  "barn-och-unga": "#cc2997",
  "konst-och-design": "#0f8285",
  "mytologi-och-legender": "#762682",
  musik: "#d43e26",
  film: "#3a48a6",
  "tv-serier": "#077cb2",
  sport: "#b05e00",
  spel: "#9931da",
  "mat-och-dryck": "#5e8003",
  "foretag-och-varumarken": "#535974",
  "vardag-och-traditioner": "#726042",
  "fordon-och-resor": "#0d6d5e",
};
const FALLBACK = Object.values(CATEGORY_COLORS);
const AVATAR_TONES = ["#ffc531", "#7fe3c4", "#ff9eb5", "#9fc2ff", "#d7b3ff", "#ffb27a"];

/** Takes the Swedish name, the id or an older name ("Djur och natur"); anything else still gets a stable colour. */
export const categoryColor = (category: string) => {
  const known = findCategory(category);
  return known ? CATEGORY_COLORS[known.id] : FALLBACK[hashSeed(category) % FALLBACK.length]!;
};
export const avatarTone = (name: string) => AVATAR_TONES[hashSeed(name) % AVATAR_TONES.length]!;
