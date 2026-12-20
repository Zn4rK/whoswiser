import type { AnswerResult, Question, QuestionStatsView, Slot } from "@whoswiser/shared";
import { statsStub, userStub, type Env } from "./env";

/**
 * Books one finished answer: the question's global statistics (and difficulty)
 * are updated against the player's skill, then the player's history and skill
 * against the question's difficulty. Returns what the player may see.
 */
export async function recordAnswer(
  env: Env, userId: string, question: Question, slot: Slot, mode: "duel" | "pool",
  pool?: { setId: string; answered: number },
): Promise<QuestionStatsView> {
  const user = userStub(env, userId);
  const theta = await user.skill(question.category);
  const correct = slot.correct === true;
  const ms = slot.elapsedMs ?? 0;
  const { b, view } = await statsStub(env, question.id).record(question.id, { choice: slot.choice ?? null, correct, ms, theta });
  await user.recordAnswer({ questionId: question.id, category: question.category, scope: question.scope ?? "global", correct, ms, mode, pool, at: slot.answeredAt ?? Date.now() }, b);
  return view;
}

export const peekStats = (env: Env, questionId: string): Promise<QuestionStatsView> => statsStub(env, questionId).peek(questionId);

export const ANSWER_STREAM = "application/x-ndjson";

/** Ship the locked verdict before any cross-object statistics work completes.
 * The second line adds stats to the same verdict. Older apps get one JSON object. */
export async function answerResponse(
  ctx: Pick<DurableObjectState, "waitUntil">,
  verdict: AnswerResult,
  stats: Promise<QuestionStatsView>,
  stream: boolean,
): Promise<Response> {
  const headers = { "Cache-Control": "private, no-store, no-transform", Vary: "Accept" };
  if (!stream) return Response.json({ ...verdict, stats: await stats }, { headers });

  const encoder = new TextEncoder();
  const line = (value: AnswerResult) => encoder.encode(JSON.stringify(value) + "\n");
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(line(verdict));
      // Leaving the question should never cancel the player's history update.
      ctx.waitUntil(stats.then((details) => {
        if (!cancelled) controller.enqueue(line({ ...verdict, stats: details }));
      }).catch((error) => {
        console.error("Could not finish answer statistics", error);
      }).finally(() => {
        if (!cancelled) controller.close();
      }));
    },
    cancel() { cancelled = true; },
  });
  return new Response(body, { headers: { ...headers, "Content-Type": ANSWER_STREAM + "; charset=utf-8" } });
}
