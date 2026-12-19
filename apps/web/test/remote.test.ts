import { afterEach, expect, it, vi } from "vitest";
import type { AnswerResult } from "@whoswiser/shared";
import { RemoteBackend } from "../src/backend/remote";
import { memoryStorage } from "../src/backend/storage";

const verdict: AnswerResult = {
  questionId: "q7", correct: true, timedOut: false, correctChoice: 2,
  elapsedMs: 1320, explanation: "Åland", source: null, opponent: null, done: false, stats: null,
};
const stats = { attempts: 40, correctShare: 0.6, difficulty: "medium", simulated: false };
const request = { round: 0, index: 0, choice: 2 };
const headers = { "Content-Type": "application/x-ndjson; charset=utf-8" };
const backend = new RemoteBackend(memoryStorage());

afterEach(() => { vi.unstubAllGlobals(); });

it("shows a duel verdict before statistics arrive, even with split UTF-8 bytes", async () => {
  let stream!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start(controller) { stream = controller; } });
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(body, { headers }));
  vi.stubGlobal("fetch", fetcher);
  const bytes = new TextEncoder().encode(JSON.stringify(verdict) + "\r\n");
  const split = bytes.indexOf(0xc3) + 1; // middle of Å
  stream.enqueue(bytes.slice(0, split));
  stream.enqueue(bytes.slice(split));
  const result = await backend.answerQuestion("id", request);
  expect(fetcher).toHaveBeenCalledWith("/api/duels/id/answer", expect.objectContaining({
    method: "POST", headers: expect.objectContaining({ Accept: "application/x-ndjson" }),
  }));
  expect(result).toMatchObject(verdict);
  stream.enqueue(new TextEncoder().encode(JSON.stringify({ ...verdict, stats })));
  stream.close();
  expect(await result.statsUpdate).toEqual(stats);
  expect(body.locked).toBe(false);
});

it.each([
  ["both lines in one chunk", JSON.stringify({ ...verdict, stats }), stats],
  ["only a verdict", "", null],
  ["truncated statistics", '{"questionId":', null],
  ["statistics for another question", JSON.stringify({ ...verdict, stats, questionId: "q8" }), null],
] as const)("handles pool responses with %s", async (_, second, expected) => {
  const response = new Response(JSON.stringify(verdict) + "\n" + second + "\n", { headers });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
  const result = await backend.poolAnswer("s003", request);
  expect(result).toMatchObject(verdict);
  expect(await result.statsUpdate).toEqual(expected);
});

it("keeps ordinary JSON verdicts and API errors working", async () => {
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(Response.json({ ...verdict, stats }))
    .mockResolvedValueOnce(Response.json({ error: { code: "not_your_turn", message: "Vänta" } }, { status: 409 })));
  expect(await backend.poolAnswer("s003", request)).toEqual({ ...verdict, stats });
  await expect(backend.answerQuestion("id", request)).rejects.toMatchObject({ code: "not_your_turn" });
});
