import { env, exports } from "cloudflare:workers";
import { evictDurableObject } from "cloudflare:test";
import { expect, it } from "vitest";
import {
  CATEGORIES, MAX_SAVED_QUIZZES, MIXED_CATEGORY, RoomViewSchema, SaveQuizSchema, TOPIC_INTRO_MS,
  type RoomView, type SavedQuiz,
} from "@whoswiser/shared";
import { roomStub, userStub } from "../src/env";
import { prepareQuiz } from "../src/room-quizzes";
import year from "../src/year-2026.json";
import { Player } from "./client";

const library = "/rooms/quizzes";
const question = { text: "Vart reste vi?", choices: ["Oslo", "Umeå", "Kiruna", "Visby"], correct: 2, explanation: "Vi såg norrsken." };
const draft = { title: "Vår resa", questions: [question] };

it("requires a real account and keeps each author's quizzes in their own library", async () => {
  const guest = await Player.guest("Gäst");
  const owner = await Player.signUp("Alma");
  const other = await Player.signUp("Bo");
  const saved = await owner.call<SavedQuiz>("POST", library, draft);
  const remove = library + "/" + saved.id + "/delete";
  expect(saved).toMatchObject(draft);
  expect((await exports.default.fetch("http://test/api" + library)).status).toBe(401);
  for (const [path, body] of [[library, undefined], [library, draft], [remove, {}]] as const) {
    const response = await guest.raw(body ? "POST" : "GET", path, body);
    expect(response.status).toBe(403);
    expect(await response.json()).toHaveProperty("error.code", "account_required");
  }
  const visitor = await guest.call<RoomView>("POST", "/rooms");
  const select = "/rooms/" + visitor.code + "/quiz";
  const choice = { game: 1, quizId: saved.id };
  expect((await guest.raw("POST", select, choice)).status).toBe(403);
  expect((await owner.raw("POST", select, choice)).status).toBe(401);
  expect((await other.raw("POST", select, choice)).status).toBe(404);
  expect((await other.raw("POST", library, saved)).status).toBe(404);
  expect(await other.call("GET", library)).toEqual([]);
  await other.call("POST", remove, {});
  await evictDurableObject(userStub(env, owner.id));
  const response = await owner.raw("GET", library);
  expect(response.headers.get("Cache-Control")).toContain("no-store");
  expect(await response.json()).toEqual([saved]);
  const updated = { ...saved, title: "Fjällresan" };
  expect(await owner.call("POST", library, updated)).toEqual(updated);
  expect(await owner.call("GET", library)).toEqual([updated]);
  const user = userStub(env, owner.id);
  await user.erase(owner.id);
  expect(await user.listQuizzes()).toEqual([]);
  expect(await user.saveQuiz(draft)).toMatchObject({ ok: false, code: "unauthorized" });
});

it("rejects malformed, abusive or oversized quizzes and bounds each account", async () => {
  const owner = await Player.signUp("Alma");
  for (const invalid of [
    { title: "  " }, { questions: [] }, { questions: Array(21).fill(question) },
    ...[{ correct: 4 }, { choices: ["En", "Två", "Tre"] }, { choices: ["Å", " å ", "Tre", "Fyra"] },
      { choices: ["", "B", "C", "D"] }, { text: "A\nB" }, { text: "A".repeat(181) }, { source: "unsafe" }]
      .map(change => ({ questions: [{ ...question, ...change }] })),
  ]) expect((await owner.raw("POST", library, { ...draft, ...invalid })).status).toBe(400);
  expect((await owner.raw("POST", library, { ...draft, title: "https://example.com" })).status).toBe(422);
  const large = { ...draft, questions: Array(20).fill({ ...question, text: "Ö".repeat(180), explanation: "Å".repeat(240) }) };
  expect((await owner.raw("POST", "/rooms", large)).status).toBe(400);
  const first = await owner.call<SavedQuiz>("POST", library, large);
  for (let i = 1; i < MAX_SAVED_QUIZZES; i++) await owner.call("POST", library, draft);
  expect((await owner.raw("POST", library, draft)).status).toBe(400);
  await owner.call("POST", library, first);
  expect((await owner.call<SavedQuiz[]>("GET", library))[0]).toEqual(first);
});

it("keeps the room copy stable through edits, deletion and eviction and drops it on replay", async () => {
  const host = await Player.signUp("Ella");
  const { code } = await host.call<RoomView>("POST", "/rooms", { play: true });
  const path = "/rooms/" + code;
  const { id } = await host.call<SavedQuiz>("POST", library, draft);
  await host.call("POST", path + "/quiz", { game: 1, quizId: id });
  await host.call("POST", library, { id, ...draft, title: "Ändrad" });
  await host.call("POST", library + "/" + id + "/delete", {});
  expect(await host.call("GET", library)).toEqual([]);
  await evictDurableObject(roomStub(env, code));
  const first = await host.call<RoomView>("POST", path + "/next", { game: 1, index: -1 });
  expect(first).toMatchObject({ total: 1, phase: "question", question: { question: question.text, topic: draft.title } });
  expect(first.details).toBeUndefined();
  expect((await host.raw("POST", path + "/quiz", { game: 1, quizId: "2026" })).status).toBe(409);
  await new Promise(resolve => setTimeout(resolve, TOPIC_INTRO_MS + 5));
  const choice = first.question!.options.indexOf("Kiruna");
  const result = await host.call<RoomView>("POST", path + "/answer", { game: 1, index: 0, choice });
  expect(result).toMatchObject({ phase: "reveal", correctChoice: choice, yourAnswerCorrect: true,
    details: { explanation: question.explanation, source: null }, players: [{ score: 1 }] });
  await host.call("POST", path + "/next", { game: 1, index: 0 });
  const lobby = await host.call<RoomView>("POST", path + "/rematch", { game: 1 });
  expect(lobby.quiz).toBeUndefined();
  expect(lobby.voting).toBeDefined();
  expect((await host.raw("POST", path + "/quiz", { game: 1, quizId: "2026" })).status).toBe(409);
  expect((await host.raw("POST", path + "/quiz", { game: 2, quizId: id })).status).toBe(404);
});

it("serves the same year quiz in both languages and keeps answers and sources off the TV until reveal", async () => {
  const host = await Player.guest("Ella");
  const { code } = await host.call<RoomView>("POST", "/rooms", { play: true });
  const path = "/rooms/" + code;
  const seat = "a".repeat(64);
  const room = roomStub(env, code);
  await room.join(seat, "Li", "en");
  const view = await host.call<RoomView>("POST", path + "/quiz", { game: 1, quizId: "2026" });
  expect(view).toMatchObject({ quiz: { kind: "2026", title: "Året 2026" }, total: 20 });
  expect(view.voting).toBeUndefined();
  const first = await host.call<RoomView>("POST", path + "/next", { game: 1, index: -1 });
  const item = year[0]!;
  const guest = await room.view(seat);
  expect(guest).toMatchObject({ ok: true, value: { quiz: { title: "2026 in review" }, question: { question: item.en.text } } });
  expect(first.question?.question).toBe(item.sv.text);
  await new Promise(resolve => setTimeout(resolve, TOPIC_INTRO_MS + 5));
  const correct = first.question!.options.indexOf(item.sv.choices[item.correct]!);
  expect(await room.answer(seat, 0, correct, 1)).toMatchObject({ ok: true, value: {
    yourAnswerCorrect: true, details: { explanation: item.en.explanation, source: { url: item.source } },
  } });
  const screen = await room.view();
  expect(screen).not.toHaveProperty("value.details");
  expect(screen).not.toHaveProperty("value.question.translation");
  const response = await host.call("POST", path + "/answer", { game: 1, index: 0, choice: correct });
  expect(RoomViewSchema.parse(response)).toMatchObject({ correctChoice: correct, details: { explanation: item.sv.explanation } });
  const reset = await host.call<RoomView>("POST", path + "/cancel", { game: 1 });
  expect(reset.quiz).toBeUndefined();
  expect(reset.players).toHaveLength(2);
});

it("includes 20 independently sourced bilingual questions with aligned answers in either host language", () => {
  expect(year).toHaveLength(20);
  expect(new Set(year.map(q => q.source)).size).toBe(20);
  for (const lang of ["en", "sv"] as const) {
    const other = lang === "en" ? "sv" : "en";
    const { quiz, questions } = prepareQuiz("2026", lang);
    SaveQuizSchema.parse({ title: quiz.title, questions: year.map(item => ({ ...item[lang], correct: item.correct })) });
    expect(new Set(questions.map(q => q.question)).size).toBe(20);
    questions.forEach((q, index) => {
      const item = year[index]!;
      expect([MIXED_CATEGORY, ...CATEGORIES.map(c => c.sv)]).toContain(q.category);
      expect(new URL(item.source).protocol).toBe("https:");
      expect(q.options[q.answer]).toBe(item[lang].choices[item.correct]);
      expect(q.translation?.options[q.answer]).toBe(item[other].choices[item.correct]);
      q.options.forEach((choice, i) => expect(q.translation?.options[i]).toBe(item[other].choices[item[lang].choices.indexOf(choice)]));
    });
  }
});
