/**
 * Question languages. A question has one id, one right answer and one option order in every
 * language, so a match stores only ids and option numbers and each player reads their own text.
 *
 * To add a language: add it here, put its texts in `questions/translations/<id>.jsonl` and run
 * `npm run questions`. No game rule, stored match or client needs to change.
 */
import { mustGet, type Bank, type Question } from "./questions";

export const LANGUAGES = [
  { id: "sv", name: "Svenska" },
  { id: "en", name: "English" },
] as const;
export type Language = (typeof LANGUAGES)[number]["id"];
/** The language the questions are written in. Every question exists in it. */
export const SOURCE_LANGUAGE: Language = "sv";
export const ALL_LANGUAGES: readonly Language[] = LANGUAGES.map((language) => language.id);

/** What a client sends to choose question language. Without it a player gets Swedish. */
export const LANGUAGE_HEADER = "X-Question-Language";

/** "en", "en-GB" and "EN" are English. Anything unknown or missing is the source language. */
export function parseLanguage(value: string | null | undefined): Language {
  const id = value?.trim().toLowerCase().split(/[-_]/)[0];
  return ALL_LANGUAGES.find((language) => language === id) ?? SOURCE_LANGUAGE;
}

/** A question's text in another language. `options` are in the source question's order. */
export interface Translation {
  topic: string;
  question: string;
  options: string[];
  explanation?: string;
}

export const translate = (question: Question, text: Translation | null | undefined): Question =>
  text ? { ...question, ...text, explanation: text.explanation } : question;

/** How the server hands out questions in every language. */
export interface Library {
  /** Every question by id in this language, or in the source language when a text is missing. Draws only from translated ones. */
  bankIn(language: Language): Bank;
  /** Draws only questions that exist in all of these languages. Read their text through `bankIn`. */
  sharedBank(languages: Iterable<Language>): Bank;
}

/** An in-memory library, for tests and scripts. The Worker has its own that reads packed files. */
export function createLibrary(source: Bank, texts: Partial<Record<Language, ReadonlyMap<string, Translation>>>): Library {
  const has = (language: Language, id: string) => language === SOURCE_LANGUAGE || !!texts[language]?.has(id);
  const only = (languages: readonly Language[], byId: Bank["byId"]): Bank => {
    const keep = ({ id }: { id: string }) => languages.every((language) => has(language, id));
    return {
      byId, categories: source.categories, all: source.all.filter(keep),
      byCategory: new Map([...source.byCategory].map(([category, questions]) => [category, questions.filter(keep)])),
    };
  };
  return {
    bankIn: (language) => only([language], {
      has: (id) => source.byId.has(id),
      get: (id) => source.byId.has(id) ? translate(mustGet(source, id), texts[language]?.get(id)) : undefined,
    }),
    sharedBank: (languages) => only([...languages], source.byId),
  };
}
