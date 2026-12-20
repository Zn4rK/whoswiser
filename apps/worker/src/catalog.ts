import type { Bank, PoolCatalog, PoolSet, Question } from "@whoswiser/shared";
import poolText from "../.generated/pools.txt";
import idsText from "../.generated/ids.txt";
import questionsText from "../.generated/questions.txt";

// Wrangler bundles the three text modules with the Worker. No network reads.
// Login, chat and idle rooms never have to parse any of them.
function readCatalog(): PoolCatalog {
  const [mixed, entries]: [PoolSet[], [string, PoolSet[]][]] = JSON.parse(poolText);
  const categories = new Map(entries);
  const byId = new Map([mixed, ...categories.values()].flat().map(set => [set.id, set]));
  return { mixed, categories, byId };
}

let pools: PoolCatalog | undefined;
export const catalog: PoolCatalog = {
  get mixed() { return (pools ??= readCatalog()).mixed; },
  get categories() { return (pools ??= readCatalog()).categories; },
  get byId() { return (pools ??= readCatalog()).byId; },
};

// The pool and stats objects usually need only one question. Parse individual
// rows on demand, retaining them for subsequent answers and the results page.
let data: (string | Question)[] | undefined;
const rows = () => data ??= questionsText.split("\n");
let ids: Record<string, number> | undefined;
function indexOf(id: string): number | undefined {
  const index = (ids ??= JSON.parse(idsText))[id];
  return typeof index === "number" ? index : undefined;
}

function questionAt(index: number): Question {
  const entries = rows();
  const entry = entries[index]!;
  if (typeof entry !== "string") return entry;
  const question: Question = JSON.parse(entry);
  entries[index] = question;
  return question;
}

let all: Question[] | undefined;
let groups: Map<string, Question[]> | undefined;
export const bankSv: Bank = {
  byId: {
    has(id) { return indexOf(id) !== undefined; },
    get(id) {
      const index = indexOf(id);
      return index === undefined ? undefined : questionAt(index);
    },
  },
  get all() {
    return all ??= rows().map((_, i) => questionAt(i));
  },
  get categories() { return [...catalog.categories.keys()]; },
  get byCategory() {
    if (!groups) {
      groups = new Map();
      for (const q of this.all) {
        const group = groups.get(q.category);
        if (group) group.push(q);
        else groups.set(q.category, [q]);
      }
    }
    return groups;
  },
};
