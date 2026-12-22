import { categoryIdOf } from "./categories";
import type { Bank } from "./questions";
import { growPoolLayout, layoutCatalog, type PoolCatalog, type PoolLayout, type PoolSet } from "./select";

/** Keep shared sets intact, then make additional sets from the translated
 * questions stranded in Swedish-only sets. Each id occurs at most once per
 * shelf. Appending to the source catalog must never change existing tickets. */
export function growInternationalLayout(bank: Bank, shared: PoolCatalog, layout: PoolLayout): PoolLayout {
  const active = layoutCatalog(bank, layout);
  const append = (stored: string[][], live: PoolSet[], candidates: PoolSet[]) => {
    const used = new Set(live.flatMap(set => set.questionIds));
    const additions = candidates.filter(set => set.questionIds.every(id => bank.byId.has(id) && !used.has(id)));
    return [...stored, ...additions.map(set => set.questionIds)];
  };
  const categories = { ...layout.categories };
  for (const [name, sets] of shared.categories) {
    const id = categoryIdOf(name);
    categories[id] = append(categories[id] ?? [], active.categories.get(name) ?? [], sets);
  }
  return growPoolLayout(bank, { mixed: append(layout.mixed, active.mixed, shared.mixed), categories });
}

/** Reuse the original ranking only for the exact same questions in the same order. */
export function internationalCatalog(bank: Bank, shared: PoolCatalog, layout: PoolLayout): PoolCatalog {
  const catalog = layoutCatalog(bank, layout);
  const byId = new Map<string, PoolSet>();
  const shelf = (sets: PoolSet[], originals: PoolSet[]) => {
    const index = new Map(originals.map(set => [JSON.stringify(set.questionIds), set]));
    return sets.map(set => {
      // The durable ranking uses the original id, while the visible number
      // is the position on the player's own shelf.
      const original = index.get(JSON.stringify(set.questionIds));
      const match = { ...set, id: original?.id ?? "en-" + set.id };
      byId.set(match.id, match);
      return match;
    });
  };
  const mixed = shelf(catalog.mixed, shared.mixed);
  const categories = new Map([...catalog.categories].map(([name, sets]) => [name, shelf(sets, shared.categories.get(name) ?? [])]));
  return { mixed, categories, byId };
}
