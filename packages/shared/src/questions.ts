import { z } from "zod";

export const QuestionSchema = z.object({
  id: z.string().min(1),
  topic: z.string().min(1),
  question: z.string().min(1),
  options: z.array(z.string().min(1)).length(4),
  answer: z.number().int().min(0).max(3),
  category: z.string().min(1),
  explanation: z.string().optional(),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  /** Where the fact can be checked. Shown to the player after they have answered. */
  source: z.object({ title: z.string().min(1), url: z.string().url() }).optional(),
  /** Internal fact-check passage. Never sent to clients; `npm run questions` drops it from the shipped bank. */
  evidence: z.string().optional(),
  answer_aliases: z.array(z.string()).optional(),
  /** How local the knowledge is: Sweden, the Nordics or the world. Selection mixes scopes. */
  scope: z.enum(["se", "nordic", "global"]).optional(),
  /** True when the question would also work translated to English. */
  english_ok: z.boolean().optional(),
});
export type Question = z.infer<typeof QuestionSchema>;

/** Swedish and Nordic questions count as local; a question without a scope counts as global. */
export const isLocal = (q: Question) => q.scope === "se" || q.scope === "nordic";

export interface Bank {
  all: readonly Question[];
  byId: ReadonlyMap<string, Question>;
  categories: readonly string[];
}

/** Validates raw JSON and indexes it. Throws on schema errors, duplicate ids or duplicate options. */
export function loadBank(raw: unknown): Bank {
  const all = z.array(QuestionSchema).min(1).parse(raw);
  const byId = new Map<string, Question>();
  for (const q of all) {
    if (byId.has(q.id)) throw new Error(`Duplicate question id: ${q.id}`);
    if (new Set(q.options).size !== 4) throw new Error(`Duplicate options in ${q.id}`);
    byId.set(q.id, q);
  }
  const categories = [...new Set(all.map((q) => q.category))].sort((a, b) => a.localeCompare(b, "sv"));
  return { all, byId, categories };
}

export function mustGet(bank: Bank, id: string): Question {
  const q = bank.byId.get(id);
  if (!q) throw new Error(`Unknown question: ${id}`);
  return q;
}
