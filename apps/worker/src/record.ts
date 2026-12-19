import type { Question, QuestionStatsView, Slot } from "@klokduell/shared";
import { statsStub, userStub, type Env } from "./env";

/**
 * Books one finished answer: the question's global statistics (and difficulty)
 * are updated against the player's skill, then the player's history and skill
 * against the question's difficulty. Returns what the player may see.
 */
export async function recordAnswer(env: Env, userId: string, question: Question, slot: Slot, mode: "duel" | "pool"): Promise<QuestionStatsView> {
  const user = userStub(env, userId);
  const theta = await user.skill(question.category);
  const correct = slot.correct === true;
  const ms = slot.elapsedMs ?? 0;
  const { b, view } = await statsStub(env, question.id).record(question.id, { choice: slot.choice ?? null, correct, ms, theta });
  await user.recordAnswer({ questionId: question.id, category: question.category, scope: question.scope ?? "global", correct, ms, mode, at: slot.answeredAt ?? Date.now() }, b);
  return view;
}

export const peekStats = (env: Env, questionId: string): Promise<QuestionStatsView> => statsStub(env, questionId).peek(questionId);
