import { z } from "zod";
import { canonicalCategory } from "./categories";

export const QuestionSchema = z.object({
  id: z.string().min(1),
  topic: z.string().min(1),
  question: z.string().min(1),
  options: z.array(z.string().min(1)).length(4),
  answer: z.number().int().min(0).max(3),
  /** Swedish category name. Older names are replaced by the current one when the bank is loaded. */
  category: z.string().min(1).transform(canonicalCategory),
  explanation: z.string().optional(),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  /** Where the fact can be checked. Shown to the player after they have answered. */
  source: z.object({ title: z.string().min(1), url: z.string().url() }).optional(),
  /** Internal fact-check passage. Never sent to clients; `npm run questions` ships only the fields the app reads. */
  evidence: z.string().optional(),
  answer_aliases: z.array(z.string()).optional(),
  /** How local the knowledge is: Sweden, the Nordics or the world. Selection mixes scopes. */
  scope: z.enum(["se", "nordic", "global"]).optional(),
  /** True when the question would also work translated to English. */
  english_ok: z.boolean().optional(),
  /** Directed editorial hints. Either direction excludes a pair from one game. */
  avoid_with: z.array(z.string().min(1)).optional(),
});
export type Question = z.infer<typeof QuestionSchema>;

/** What it takes to draw a question. Selection never reads the text, so a Worker can keep these in memory and look the text up by id. */
export type QuestionInfo = Pick<Question, "id" | "category" | "difficulty" | "scope" | "avoid_with" | "english_ok">;

/** Swedish and Nordic questions count as local; a question without a scope counts as global. */
export const isLocal = (q: Pick<Question, "scope">) => q.scope === "se" || q.scope === "nordic";

export interface Bank {
  /** All editorial links, including questions that a different language may have drawn earlier. */
  conflictSource?: readonly QuestionInfo[];
  all: readonly QuestionInfo[];
  byId: Pick<ReadonlyMap<string, Question>, "get" | "has">;
  /** Swedish names, sorted for a Swedish reader. */
  categories: readonly string[];
  /** Every category's questions, in bank order. */
  byCategory: ReadonlyMap<string, readonly QuestionInfo[]>;
}

/** A bank read from JSON, with every text at hand. */
export interface LoadedBank extends Bank {
  all: readonly Question[];
  byCategory: ReadonlyMap<string, readonly Question[]>;
}

const isText = (value: unknown): value is string => typeof value === "string" && value.length > 0;
const SCOPES: ReadonlySet<unknown> = new Set(["se", "nordic", "global"]);
/** An ordinary web address with a named host. Anything more exotic is left to the schema's URL check. */
const PLAIN_URL = /^https?:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,}\/\S*$/i;

/**
 * The quick way through a well-formed shipped question: the same rules and the same result as
 * QuestionSchema, at a fraction of the cost, which matters when thirteen thousand questions are
 * checked every time a Worker starts. Anything it is not sure about returns null and
 * goes to QuestionSchema, which stays the authority and writes the error messages.
 */
function quickQuestion(row: unknown): Question | null {
  if (typeof row !== "object" || row === null) return null;
  const r = row as Record<string, unknown>;
  const { options, answer, difficulty, explanation, source, scope, english_ok } = r;
  if (!isText(r.id) || !isText(r.topic) || !isText(r.question) || !isText(r.category)) return null;
  if (!Array.isArray(options) || options.length !== 4 || !options.every(isText)) return null;
  if (answer !== 0 && answer !== 1 && answer !== 2 && answer !== 3) return null;
  if (difficulty !== 1 && difficulty !== 2 && difficulty !== 3) return null;
  if (explanation !== undefined && typeof explanation !== "string") return null;
  if (scope !== undefined && !SCOPES.has(scope)) return null;
  if (english_ok !== undefined && typeof english_ok !== "boolean") return null;
  if (r.avoid_with !== undefined && (!Array.isArray(r.avoid_with) || !r.avoid_with.every(isText))) return null;
  if (r.evidence !== undefined || r.answer_aliases !== undefined) return null;
  const question: Question = { id: r.id, topic: r.topic, question: r.question, options: [...options], answer, category: canonicalCategory(r.category), difficulty };
  if (explanation !== undefined) question.explanation = explanation;
  if (source !== undefined) {
    if (typeof source !== "object" || source === null) return null;
    const { title, url } = source as Record<string, unknown>;
    if (!isText(title) || typeof url !== "string" || !PLAIN_URL.test(url)) return null;
    question.source = { title, url };
  }
  if (scope !== undefined) question.scope = scope as Question["scope"];
  if (english_ok !== undefined) question.english_ok = english_ok;
  if (r.avoid_with !== undefined) question.avoid_with = [...r.avoid_with];
  return question;
}

/** Validates raw JSON and indexes it. Throws on schema errors, duplicate ids or duplicate options. */
export function loadBank(raw: unknown): LoadedBank {
  if (!Array.isArray(raw) || raw.length === 0) z.array(QuestionSchema).min(1).parse(raw);
  const all = (raw as unknown[]).map((row, i) => {
    const quick = quickQuestion(row);
    if (quick) return quick;
    const result = QuestionSchema.safeParse(row);
    if (result.success) return result.data;
    throw new z.ZodError(result.error.issues.map((issue) => ({ ...issue, path: [i, ...issue.path] })));
  });
  const byId = new Map<string, Question>();
  const byCategory = new Map<string, Question[]>();
  for (const q of all) {
    if (byId.has(q.id)) throw new Error(`Duplicate question id: ${q.id}`);
    if (new Set(q.options).size !== 4) throw new Error(`Duplicate options in ${q.id}`);
    byId.set(q.id, q);
    const group = byCategory.get(q.category);
    if (group) group.push(q);
    else byCategory.set(q.category, [q]);
  }
  const categories = [...byCategory.keys()].sort((a, b) => a.localeCompare(b, "sv"));
  return { all, byId, categories, byCategory };
}

export function mustGet(bank: Bank, id: string): Question {
  const q = bank.byId.get(id);
  if (!q) throw new Error(`Unknown question: ${id}`);
  return q;
}
