import { gunzipSync } from "node:zlib";
import {
  ALL_LANGUAGES, catalogFor, LANGUAGES, SOURCE_LANGUAGE, translate,
  type Bank, type Language, type Library, type PoolCatalog, type PoolSet, type Question, type QuestionInfo,
} from "@whoswiser/shared";
import indexText from "../.generated/index.txt";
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

function questionIn(language: Language, index: number): Question {
  const question = (readSource ??= reader<Question>(packed[SOURCE_LANGUAGE]))(index)!;
  if (language === SOURCE_LANGUAGE) return question;
  let read = readers.get(language);
  if (!read) readers.set(language, read = reader<Short>(packed[language]));
  const text = read(index);
  return translate(question, text && { topic: text[0], question: text[1], options: text[2], explanation: text[3] });
}

interface Index {
  all: QuestionInfo[];
  names: string[];
  at: Map<string, number>;
  /** "1" per question that exists in the language. */
  languages: Record<string, string>;
}
let loaded: Index | undefined;
function index(): Index {
  if (loaded) return loaded;
  const { ids, names, category, difficulty, scope, languages } = JSON.parse(indexText);
  const scopes: Record<string, QuestionInfo["scope"]> = { s: "se", n: "nordic", g: "global" };
  const all: QuestionInfo[] = ids.map((id: string, i: number) => ({
    id, category: names[category[i]], difficulty: Number(difficulty[i]), scope: scopes[scope[i]],
  }));
  return loaded = { all, names, at: new Map(all.map(({ id }, i) => [id, i])), languages };
}

/** Whether the question exists in every one of these languages. */
const exists = (at: number, languages: readonly Language[]) =>
  languages.every((language) => language === SOURCE_LANGUAGE || index().languages[language]?.[at] === "1");

const byId = (language: Language): Bank["byId"] => ({
  has: (id) => index().at.has(id),
  get: (id) => {
    const at = index().at.get(id);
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
function readCatalog(): PoolCatalog {
  const [mixed, entries]: [PoolSet[], [string, PoolSet[]][]] = JSON.parse(poolText);
  const categories = new Map(entries);
  return { mixed, categories, byId: new Map([mixed, ...categories.values()].flat().map((set) => [set.id, set])) };
}
/** Every set. Use it to look up a set that has been started or played. */
export const catalog: PoolCatalog = {
  get mixed() { return (pools ??= readCatalog()).mixed; },
  get categories() { return (pools ??= readCatalog()).categories; },
  get byId() { return (pools ??= readCatalog()).byId; },
};
const catalogs = new Map<Language, PoolCatalog>();
/** The sets that can be played from start to finish in this language. */
export function catalogIn(language: Language): PoolCatalog {
  if (language === SOURCE_LANGUAGE) return catalog;
  let result = catalogs.get(language);
  if (!result) {
    const { at } = index();
    catalogs.set(language, result = catalogFor(catalog, (id) => exists(at.get(id)!, [language])));
  }
  return result;
}

export const languageList = () => LANGUAGES.map(({ id, name }) => ({ id, name, questions: bankIn(id).all.length }));
