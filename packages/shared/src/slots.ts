/**
 * A slot is one player's attempt at one question: the option order they were
 * shown, when the clock started and what they answered. Shared by duels and
 * the pool mode. All timing is decided here from the caller's `now`.
 */
import { ANSWER_GRACE_MS, ANSWER_TIME_MS, PICK_INTRO_MS, TOPIC_INTRO_MS } from "./config";
import type { AnswerResult, Mark, QuestionView } from "./contract";
import type { Question } from "./questions";
import { createRng, shuffled } from "./rng";

export interface Slot {
  /** order[shown index] = index in the question's original options. */
  order: number[];
  startsAt: number;
  answeredAt?: number;
  /** Original option index, or null on timeout. */
  choice?: number | null;
  correct?: boolean;
  elapsedMs?: number;
}

export type QuestionEntry = "pick" | "next";

export function openSlot(seed: string, now: number, entry: QuestionEntry = "next"): Slot {
  const intro = entry === "pick" ? PICK_INTRO_MS : TOPIC_INTRO_MS;
  return { order: shuffled([0, 1, 2, 3], createRng(seed)), startsAt: now + intro };
}

export const isAnswered = (slot: Slot | null | undefined): slot is Slot => slot?.answeredAt !== undefined;
export const isPending = (slot: Slot | null | undefined): slot is Slot => !!slot && slot.answeredAt === undefined;
export const isOverdue = (slot: Slot, now: number) => now > slot.startsAt + ANSWER_TIME_MS + ANSWER_GRACE_MS;

/** Records an answer. `shown` indexes the shuffled options; null or a late answer counts as a timeout. */
export function closeSlot(slot: Slot, question: Question, shown: number | null, now: number): void {
  const late = isOverdue(slot, now);
  const choice = late || shown === null ? null : (slot.order[shown] ?? null);
  slot.answeredAt = now;
  slot.choice = choice;
  slot.correct = choice === question.answer;
  slot.elapsedMs = choice === null ? ANSWER_TIME_MS : Math.min(ANSWER_TIME_MS, Math.max(0, now - slot.startsAt));
}

export const markOf = (slot: Slot | null | undefined): Mark | null =>
  isAnswered(slot) ? (slot.correct ? "right" : "wrong") : null;

export function toQuestionView(
  slot: Slot,
  question: Question,
  at: { round: number; index: number; total: number },
  now: number,
): QuestionView {
  return {
    ...at,
    category: question.category,
    topic: question.topic,
    question: question.question,
    options: slot.order.map((i) => question.options[i]!),
    startsAt: slot.startsAt,
    timeLimitMs: ANSWER_TIME_MS,
    serverNow: now,
  };
}

export function toAnswerResult(slot: Slot, question: Question, done: boolean): AnswerResult {
  return {
    questionId: question.id,
    correct: slot.correct === true,
    timedOut: slot.choice === null,
    correctChoice: slot.order.indexOf(question.answer),
    elapsedMs: slot.elapsedMs ?? 0,
    explanation: question.explanation ?? null,
    source: question.source ?? null,
    opponent: null,
    done,
    stats: null,
  };
}
