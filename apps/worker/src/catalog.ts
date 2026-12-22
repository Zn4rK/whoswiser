import { gunzipSync } from "node:zlib";
import {
  ALL_LANGUAGES, compatible, conflicts, LANGUAGES, SOURCE_LANGUAGE, translate,
  type Bank, type Language, type Library, type PoolCatalog, type PoolSet, type Question, type QuestionInfo,
} from "@whoswiser/shared";
import indexText from "../.generated/index.txt";
import englishPools from "../.generated/pools.en.txt";
import poolText from "../.generated/pools.txt";
import packedEn from "../.generated/questions.en.bin";
import packedSv from "../.generated/questions.sv.bin";

// Wrangler bundles these modules with the Worker. No network reads. Login, chat
// and idle rooms never have to parse any of them.
const packed: Record<Language, ArrayBuffer> = { sv: packedSv, en: packedEn };

const decoder = new TextDecoder();

/** Reads rows from a file written by scripts/pack-bank.ts, unpacking one block at a time. */
function reader<Row>(file: ArrayBuffer): (index: number) => Row | null {
  const [size, count] = new Uint32Array(file, 0, 2) as unknown as [number, number];
  const ends = new Uint32Array(file, 8, count);
  const start = 8 + count * 4;
  // A round or a set touches a handful of blocks. Keep the latest ones, oldest first.
  const recent = new Map<number, Row[]>();
  return (index) => {
    const number = Math.floor(index / size);
    let block = recent.get(number);
    if (block) recent.delete(number);
    else {
      const from = start + (number ? ends[number - 1]! : 0);
      block = JSON.parse(decoder.decode(gunzipSync(new Uint8Array(file, from, start + ends[number]! - from)))) as Row[];
      if (recent.size >= 48) recent.delete(recent.keys().next().value!);
    }
    recent.set(number, block);
    return block[index % size] ?? null;
  };
}

type Short = [topic: string, question: string, options: string[], explanation?: string];
let readSource: ((index: number) => Question | null) | undefined;
const readers = new Map<Language, (index: number) => Short | null>();

function questionIn(language: Language, position: number): Question {
  const question = (readSource ??= reader<Question>(packed[SOURCE_LANGUAGE]))(position)!;
  if (language === SOURCE_LANGUAGE || position >= index().all.length) return question;
  let read = readers.get(language);
  if (!read) readers.set(language, read = reader<Short>(packed[language]));
  const text = read(position);
  return translate(question, text && { topic: text[0], question: text[1], options: text[2], explanation: text[3] });
}

interface Index {
  all: QuestionInfo[];
  names: string[];
  at: Map<string, number>;
  retired: Map<string, number>;
  /** "1" per question that exists in the language. */
  languages: Record<string, string>;
}
let loaded: Index | undefined;
function index(): Index {
  if (loaded) return loaded;
  const { ids, names, category, difficulty, scope, languages, avoid, retired } = JSON.parse(indexText);
  const scopes: Record<string, QuestionInfo["scope"]> = { s: "se", n: "nordic", g: "global" };
  const all: QuestionInfo[] = ids.map((id: string, i: number) => ({
    id, category: names[category[i]], difficulty: Number(difficulty[i]), scope: scopes[scope[i]],
    ...(avoid[id] && { avoid_with: avoid[id] }),
  }));
  return loaded = {
    all, names, at: new Map(all.map(({ id }, i) => [id, i])), languages,
    retired: new Map(retired.map((id: string, i: number) => [id, all.length + i])),
  };
}

/** Whether the question exists in every one of these languages. */
const exists = (at: number, languages: readonly Language[]) =>
  languages.every((language) => language === SOURCE_LANGUAGE || index().languages[language]?.[at] === "1");

const byId = (language: Language): Bank["byId"] => ({
  has: (id) => index().at.has(id) || index().retired.has(id),
  get: (id) => {
    const at = index().at.get(id) ?? index().retired.get(id);
    return at === undefined ? undefined : questionIn(language, at);
  },
});

const banks = new Map<string, Bank>();
function bank(key: string, languages: readonly Language[], texts: Language): Bank {
  let result = banks.get(key);
  if (!result) {
    let all: QuestionInfo[] | undefined;
    let groups: Map<string, QuestionInfo[]> | undefined;
    result = {
      byId: byId(texts),
      get conflictSource() { return index().all; },
      get categories() { return index().names; },
      get all() { return all ??= index().all.filter((_, at) => exists(at, languages)); },
      get byCategory() {
        if (!groups) {
          groups = new Map(index().names.map((name) => [name, []]));
          for (const q of this.all) groups.get(q.category)!.push(q);
        }
        return groups;
      },
    };
    banks.set(key, result);
  }
  return result;
}

export const { bankIn, sharedBank }: Library = {
  bankIn: (language) => bank(language, [language], language),
  sharedBank: (languages) => {
    const wanted = new Set(languages);
    const list = ALL_LANGUAGES.filter((language) => wanted.has(language));
    return bank(`shared:${list}`, list, SOURCE_LANGUAGE);
  },
};
/** The source bank: every question, in the language it was written. */
export const bankSv = bankIn(SOURCE_LANGUAGE);

let pools: PoolCatalog | undefined;
const retired = new Map<string, PoolSet>();
function readCatalog(): PoolCatalog {
  const [mixed, entries, history]: [PoolSet[], [string, PoolSet[]][], PoolSet[]] = JSON.parse(poolText);
  for (const set of history) retired.set(set.id, set);
  const categories = new Map(entries);
  return { mixed, categories, byId: new Map([mixed, ...categories.values()].flat().map((set) => [set.id, set])) };
}
/** Original tickets. English players share rankings on fully translated sets. */
export const catalog: PoolCatalog = {
  get mixed() { return (pools ??= readCatalog()).mixed; },
  get categories() { return (pools ??= readCatalog()).categories; },
  get byId() { return (pools ??= readCatalog()).byId; },
};
let international: PoolCatalog | undefined;
function readInternational(): PoolCatalog {
  const mixed: PoolSet[] = [];
  const categories = new Map<string, PoolSet[]>([...catalog.categories.keys()].map(name => [name, []]));
  const byId = new Map<string, PoolSet>();
  for (const item of JSON.parse(englishPools) as (PoolSet | [string, number])[]) {
    const set = Array.isArray(item) ? { ...catalog.byId.get(item[0])!, number: item[1] } : item;
    if (set.category === null) mixed.push(set);
    else categories.get(set.category)!.push(set);
    byId.set(set.id, set);
  }
  return { mixed, categories, byId };
}

export function catalogIn(language: Language): PoolCatalog {
  return language === SOURCE_LANGUAGE ? catalog : (international ??= readInternational());
}

/** Results use the original ticket even after a language change or retirement. */
export function lookupSet(id: string, language: Language = SOURCE_LANGUAGE): PoolSet | undefined {
  if (id.startsWith("en-")) return catalogIn("en").byId.get(id);
  return catalogIn(language).byId.get(id) ?? catalog.byId.get(id) ?? retired.get(id);
}

/** Previously started Swedish runs can finish on the archived questions.
 * Never reopen a set containing a pair that gives the answer away. */
export function resumable(id: string, language: Language): PoolSet | undefined {
  const active = catalogIn(language).byId.get(id);
  if (active || language !== SOURCE_LANGUAGE) return active;
  const previous = retired.get(id);
  return previous && compatible(conflicts(index().all), previous.questionIds) ? previous : undefined;
}

export const languageList = () => LANGUAGES.map(({ id, name }) => ({ id, name, questions: bankIn(id).all.length }));
