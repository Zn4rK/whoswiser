/**
 * Pool mode ("Mot alla"): a fixed set of questions that everyone plays alone,
 * ranked against everyone else who played the same set. Pure, like duel.ts.
 */
import type { AnswerRequest, AnswerResult, Mark, PoolNext, PoolOverview, PoolResult, QuestionView } from "./contract";
import { canonicalCategory } from "./categories";
import { GameError } from "./errors";
import { mustGet, type Bank } from "./questions";
import { nextPoolSet, setsOf, type PoolCatalog, type PoolProgress, type PoolSet } from "./select";
import { closeSlot, isAnswered, isOverdue, isPending, openSlot, toAnswerResult, toQuestionView, type QuestionEntry, type Slot } from "./slots";

export interface PoolRun {
  setId: string;
  userId: string;
  slots: (Slot | null)[];
}

/** One finished run, reduced to what the ranking needs. */
export interface PoolEntry {
  score: number;
  timeMs: number;
  /** marks[i] = answered question i right. */
  marks: boolean[];
}

/** Aggregates over every finished run of a set. The Worker keeps these in SQL. */
export interface PoolAggregate {
  players: number;
  /** distribution[n] = players with exactly n right. */
  distribution: number[];
  /** rightCounts[i] = players who answered question i right. */
  rightCounts: number[];
  /** Players strictly ahead of the viewer. */
  ahead: number;
}

export const newPoolRun = (set: PoolSet, userId: string): PoolRun => ({
  setId: set.id,
  userId,
  slots: set.questionIds.map(() => null),
});

export const answeredCount = (run: PoolRun) => run.slots.filter(isAnswered).length;
export const isRunFinished = (run: PoolRun) => run.slots.every(isAnswered);

function settleRun(run: PoolRun, set: PoolSet, bank: Bank, now: number): void {
  run.slots.forEach((slot, i) => {
    if (isPending(slot) && isOverdue(slot, now)) closeSlot(slot, mustGet(bank, set.questionIds[i]!), null, now);
  });
}

export function revealPoolQuestion(run: PoolRun, set: PoolSet, bank: Bank, now: number, entry?: QuestionEntry): QuestionView {
  settleRun(run, set, bank, now);
  const index = run.slots.findIndex((slot) => !isAnswered(slot));
  if (index < 0) throw new GameError("set_finished");
  const question = mustGet(bank, set.questionIds[index]!);
  const slot = (run.slots[index] ??= openSlot(`${set.id}:${run.userId}:${question.id}`, now, entry));
  return toQuestionView(slot, question, { round: 0, index, total: set.questionIds.length }, now);
}

export function answerPoolQuestion(run: PoolRun, set: PoolSet, request: AnswerRequest, bank: Bank, now: number): AnswerResult {
  const slot = run.slots[request.index];
  if (!slot) throw new GameError("no_open_question");
  const question = mustGet(bank, set.questionIds[request.index]!);
  if (!isAnswered(slot)) closeSlot(slot, question, request.choice, now);
  return toAnswerResult(slot, question, isRunFinished(run));
}

export function entryOf(run: PoolRun): PoolEntry {
  const marks = run.slots.map((slot) => slot?.correct === true);
  return {
    marks,
    score: marks.filter(Boolean).length,
    timeMs: run.slots.reduce((sum, slot) => sum + (slot?.elapsedMs ?? 0), 0),
  };
}

/** Higher score first, then lower time. */
export const isAhead = (a: PoolEntry, b: PoolEntry) => a.score > b.score || (a.score === b.score && a.timeMs < b.timeMs);

/** Aggregates a full list of entries (the viewer's own included) in memory. */
export function aggregate(entries: readonly PoolEntry[], mine: PoolEntry): PoolAggregate {
  const size = mine.marks.length;
  const distribution = Array<number>(size + 1).fill(0);
  const rightCounts = Array<number>(size).fill(0);
  let ahead = 0;
  for (const entry of entries) {
    distribution[entry.score] = (distribution[entry.score] ?? 0) + 1;
    entry.marks.forEach((right, i) => right && rightCounts[i]!++);
    if (isAhead(entry, mine)) ahead++;
  }
  return { players: entries.length, distribution, rightCounts, ahead };
}

function reviewedAnswer(slot: Slot | null | undefined, options: string[]) {
  if (!isAnswered(slot) || slot.choice === undefined) return {};
  if (slot.choice === null) return { yourAnswer: null, timedOut: true };
  // closeSlot already converted the shuffled choice to its original option index.
  return { yourAnswer: options[slot.choice]!, timedOut: false, elapsedMs: slot.elapsedMs };
}

export function buildPoolResult(
  set: PoolSet, mine: PoolEntry, stats: PoolAggregate, bank: Bank, simulated: boolean, mySlots?: PoolRun["slots"],
): PoolResult {
  const others = stats.players - 1;
  return {
    setId: set.id,
    number: set.number,
    category: set.category,
    score: mine.score,
    timeMs: mine.timeMs,
    players: stats.players,
    rank: stats.ahead + 1,
    percentile: others > 0 ? Math.round((100 * (others - stats.ahead)) / others) : null,
    distribution: stats.distribution,
    questions: set.questionIds.map((id, i) => {
      const question = mustGet(bank, id);
      const you: Mark = mine.marks[i] ? "right" : "wrong";
      return {
        category: question.category,
        topic: question.topic,
        question: question.question,
        correctAnswer: question.options[question.answer]!,
        you,
        ...reviewedAnswer(mySlots?.[i], question.options),
        explanation: question.explanation ?? null,
        source: question.source ?? null,
        correctShare: stats.players > 0 ? (stats.rightCounts[i] ?? 0) / stats.players : 0,
      };
    }),
    simulated,
  };
}

/** Picks the player's next set in a category (null = mixed). `answered` says how far a begun set has come. */
export function planNextSet(catalog: PoolCatalog, category: string | null, progress: PoolProgress, answered: (set: PoolSet) => number): PoolNext {
  if (category !== null) category = canonicalCategory(category);
  const sets = setsOf(catalog, category);
  if (!sets) throw new GameError("invalid_category", "Unknown category");
  const set = nextPoolSet(sets, progress);
  return {
    ticket: set && { setId: set.id, number: set.number, category, questionCount: set.questionIds.length, answered: answered(set) },
    category,
    setsPlayed: sets.filter((s) => progress.played.has(s.id)).length,
    setsTotal: sets.length,
  };
}

export function poolOverview(catalog: PoolCatalog, played: ReadonlySet<string>): PoolOverview {
  const shelf = (sets: readonly PoolSet[]) => ({ setsTotal: sets.length, setsPlayed: sets.filter((s) => played.has(s.id)).length });
  return {
    mixed: shelf(catalog.mixed),
    categories: [...catalog.categories].map(([category, sets]) => ({ category, ...shelf(sets) })),
  };
}
