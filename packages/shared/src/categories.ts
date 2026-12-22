import { TAXONOMY } from "./taxonomy";

/**
 * The categories, in the order of questions/taxonomy.json. `taxonomy.ts` is a
 * generated copy of that file (`npm run categories`), so the app never reads
 * questions/ at runtime. A question's `category` holds the Swedish name; the id
 * is the stable handle used in pool set ids and for colours.
 */
export type CategoryId = (typeof TAXONOMY)[number]["id"];
export interface Category {
  id: CategoryId;
  /** Swedish name: what questions carry and what the UI shows. */
  sv: string;
  /** English display name. */
  en: string;
}
export const CATEGORIES: readonly Category[] = TAXONOMY;

/** Names from before the 24-category taxonomy, still found in older banks and stored games. */
export const LEGACY_CATEGORIES: Readonly<Record<string, CategoryId>> = {
  "Djur och natur": "djur",
  Språk: "sprak-och-ord",
  "Konst och kultur": "konst-och-design",
  "Film och tv": "film",
  "Film & TV": "film",
  "Sport och spel": "sport",
  Samhälle: "vardag-och-traditioner",
};

/** "Natur och väder" → "natur-och-vader". For a taxonomy category this is its id. */
export const categorySlug = (category: string) =>
  category
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const byId = new Map<string, Category>(CATEGORIES.map((category) => [category.id, category]));
const byName = new Map<string, Category>([
  ...CATEGORIES.map((category) => [category.sv, category] as const),
  ...Object.entries(LEGACY_CATEGORIES).map(([name, id]) => [name, byId.get(id)!] as const),
]);

/** Looks a category up by Swedish name, id or an older name. Undefined for anything outside the taxonomy. */
export const findCategory = (nameOrId: string): Category | undefined => byName.get(nameOrId) ?? byId.get(nameOrId);

/** The current Swedish name; a name outside the taxonomy is returned as it is. */
export const canonicalCategory = (nameOrId: string): string => findCategory(nameOrId)?.sv ?? nameOrId;

/** The stable id; a name outside the taxonomy gets its slug, so it still works everywhere. */
export const categoryIdOf = (nameOrId: string): string => findCategory(nameOrId)?.id ?? categorySlug(nameOrId);

/** Only display names change. Picks, votes and artwork keep the canonical category key. */
export function categoryLabel(name: string, language: import("./language").Language): string {
  if (name === "Blandat") return language === "en" ? "Mixed" : name;
  return findCategory(name)?.[language] ?? name;
}
