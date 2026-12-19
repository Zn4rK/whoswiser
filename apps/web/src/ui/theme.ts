import { hashSeed } from "@klokduell/shared";

/** Stage colours. Each category lights the question screen in its own hue; all carry white text. */
export const CATEGORY_COLORS: Record<string, string> = {
  Geografi: "#1668dc",
  Historia: "#a8501c",
  Vetenskap: "#6947e8",
  "Djur och natur": "#16854b",
  Språk: "#cf2f68",
  Litteratur: "#93309a",
  Musik: "#d8442a",
  "Konst och kultur": "#0c8493",
  "Film och tv": "#3a48a6",
  "Film & TV": "#3a48a6",
  "Sport och spel": "#c26a08",
  Sport: "#c26a08",
  "Mat och dryck": "#667f14",
  Samhälle: "#44607c",
  "Kropp och knopp": "#a3800c",
};
const FALLBACK = Object.values(CATEGORY_COLORS);
const AVATAR_TONES = ["#ffc531", "#7fe3c4", "#ff9eb5", "#9fc2ff", "#d7b3ff", "#ffb27a"];

export const categoryColor = (category: string) => CATEGORY_COLORS[category] ?? FALLBACK[hashSeed(category) % FALLBACK.length]!;
export const avatarTone = (name: string) => AVATAR_TONES[hashSeed(name) % AVATAR_TONES.length]!;
