import { canonicalCategory, categoryIdOf } from "./categories";
import { CATEGORY_CHOICES, POOL_SET_SIZE, QUESTIONS_PER_ROUND } from "./config";
import { isLocal, type Bank, type Question } from "./questions";
import { createRng, shuffled, type Rng } from "./rng";

/** Offered when no single category has enough unused questions left. */
export const MIXED_CATEGORY = "Blandat";

const inCategory = (q: Question, category: string) => category === MIXED_CATEGORY || q.category === category;

/** Up to three categories that still have a full round of unused questions, never the previous one. */
export function categoryChoices(bank: Bank, used: ReadonlySet<string>, previous: string | null, rng: Rng): string[] {
  const viable = bank.categories.filter(category => {
    if (category === previous) return false;
    let available = 0;
    for (const question of bank.byCategory.get(category) ?? []) {
      if (!used.has(question.id)) available++;
      if (available === QUESTIONS_PER_ROUND) return true;
    }
    return false;
  });
  return viable.length > 0 ? shuffled(viable, rng).slice(0, CATEGORY_CHOICES) : [MIXED_CATEGORY];
}

export interface SelectionFilter {
  /** Already used in this duel. */
  used: ReadonlySet<string>;
  /** Seen before by either player; allowed only when nothing fresh is left. */
  seen: ReadonlySet<string>;
  /** Quarantined after reports; never selected. */
  blocked?: ReadonlySet<string>;
}

/** Share of a round or set that should be Swedish or Nordic, when the bank allows it. */
export const LOCAL_SHARE = 1 / 3;

/**
 * Takes `count` questions from tiers of decreasing preference. Within each tier
 * it first fills what is missing of the local and the global quota, and only
 * then tops up with whatever scope the tier has left.
 */
function takeBalanced(tiers: Question[][], count: number): Question[] {
  const localTarget = Math.round(count * LOCAL_SHARE);
  const picked: Question[] = [];
  const locals = () => picked.filter(isLocal).length;
  for (const tier of tiers) {
    const rest = [...tier];
    const take = (wanted: (q: Question) => boolean, limit: number) => {
      for (let i = 0; i < rest.length && limit > 0 && picked.length < count; ) {
        if (wanted(rest[i]!)) {
          picked.push(...rest.splice(i, 1));
          limit--;
        } else i++;
      }
    };
    take(isLocal, localTarget - locals());
    take((q) => !isLocal(q), count - localTarget - (picked.length - locals()));
    take(() => true, count);
    if (picked.length >= count) break;
  }
  return picked;
}

/**
 * Picks a round: unused in this duel and not quarantined, preferring questions no
 * player has seen, mixing local and global scope, ordered easy → hard. Falls back
 * to seen questions, then to other categories, before giving up.
 */
export function selectRound(bank: Bank, category: string, filter: SelectionFilter, rng: Rng, count = QUESTIONS_PER_ROUND): string[] {
  const fresh = shuffled(bank.all.filter((q) => !filter.used.has(q.id) && !filter.blocked?.has(q.id)), rng);
  const picked = takeBalanced(
    [
      fresh.filter((q) => inCategory(q, category) && !filter.seen.has(q.id)),
      fresh.filter((q) => inCategory(q, category) && filter.seen.has(q.id)),
      fresh.filter((q) => !inCategory(q, category)),
    ],
    count,
  );
  if (picked.length < count) throw new Error("Question bank is too small for another round");
  return picked.sort((a, b) => a.difficulty - b.difficulty).map((q) => q.id);
}

export interface PoolSet {
  id: string;
  number: number;
  /** null for the mixed sets ("Blandat"). */
  category: string | null;
  questionIds: string[];
}

/**
 * Cuts questions into fixed sets, deterministically. Local questions are dealt
 * round-robin over all sets (at most half a set each) and the rest is filled
 * with global ones, so every set gets the mix its source allows and none ends
 * up all-Swedish unless the source is.
 */
function buildSets(questions: readonly Question[], seed: string, category: string | null, size: number): PoolSet[] {
  const rng = createRng(seed);
  const all = shuffled(questions, rng);
  const count = Math.floor(all.length / size);
  const groups: Question[][] = Array.from({ length: count }, () => []);
  const leftover: Question[] = [];
  all.filter(isLocal).forEach((q, i) => {
    const group = groups[i % Math.max(1, count)];
    if (group && group.length < Math.ceil(size / 2)) group.push(q);
    else leftover.push(q);
  });
  const fill = [...all.filter((q) => !isLocal(q)), ...leftover];
  let next = 0;
  return groups.map((group, i) => {
    while (group.length < size) group.push(fill[next++]!);
    const number = i + 1;
    const serial = String(number).padStart(3, "0");
    return { id: category === null ? `s${serial}` : `${categoryIdOf(category)}-${serial}`, number, category, questionIds: shuffled(group, rng).map((q) => q.id) };
  });
}

/**
 * The mixed sets ("Blandat"), derived from the whole bank so the Worker and the
 * local backend agree. The layout changes when the bank changes; production
 * would store curated sets instead.
 */
export const poolSets = (bank: Bank, size = POOL_SET_SIZE): PoolSet[] => buildSets(bank.all, "pool-v2", null, size);

/** One category's own sets. Their ids carry the category id ("natur-och-vader-001"), so they never collide with the mixed sets. */
export const categoryPoolSets = (bank: Bank, category: string, size = POOL_SET_SIZE): PoolSet[] =>
  buildSets(bank.byCategory.get(category) ?? [], `pool-v2:${category}`, category, size);

export interface PoolCatalog {
  mixed: PoolSet[];
  categories: ReadonlyMap<string, PoolSet[]>;
  byId: ReadonlyMap<string, PoolSet>;
}

/** Every pool set there is: the mixed ones and each category's. A question is in one mixed set and one category set. */
export function poolCatalog(bank: Bank, size = POOL_SET_SIZE): PoolCatalog {
  const mixed = poolSets(bank, size);
  const categories = new Map(bank.categories.map((category) => [category, categoryPoolSets(bank, category, size)]));
  const byId = new Map([mixed, ...categories.values()].flat().map((set) => [set.id, set]));
  return { mixed, categories, byId };
}

/** The sets for a category (Swedish name, id or an older name), or the mixed ones for null. Undefined for an unknown category. */
export const setsOf = (catalog: PoolCatalog, category: string | null): PoolSet[] | undefined =>
  category === null ? catalog.mixed : catalog.categories.get(canonicalCategory(category));

export interface PoolProgress {
  /** Finished set ids. */
  played: ReadonlySet<string>;
  /** Begun but not finished: these come first, so a player resumes where they left off. */
  started?: ReadonlySet<string>;
  /** Question ids the player has seen anywhere (duels, other sets). */
  seen?: ReadonlySet<string>;
  /** Quarantined question ids: a set containing one is skipped until it is cleared. */
  blocked?: ReadonlySet<string>;
}

/**
 * The player's next set: a begun one first, otherwise the unplayed set with the
 * fewest questions they have already seen, lowest number on a tie. With nothing
 * seen that is simply the first unplayed set, which keeps players on the same sets.
 */
export function nextPoolSet(sets: readonly PoolSet[], progress: PoolProgress): PoolSet | null {
  const playable = (set: PoolSet) => !progress.played.has(set.id)
    && !set.questionIds.some(id => progress.blocked?.has(id));
  // Check resumable sets before returning the first fresh candidate, even
  // when there are thousands of mixed sets and no question history.
  const { started, seen } = progress;
  if (started?.size) {
    const begun = sets.find(set => started.has(set.id) && playable(set));
    if (begun) return begun;
  }
  let best: PoolSet | null = null;
  let leastSeen = Infinity;
  for (const set of sets) {
    if (!playable(set)) continue;
    if (!seen?.size) return set;
    let count = 0;
    for (const id of set.questionIds) {
      if (seen.has(id)) count++;
      if (count >= leastSeen) break;
    }
    if (count === 0) return set;
    if (count < leastSeen) {
      best = set;
      leastSeen = count;
    }
  }
  return best;
}
