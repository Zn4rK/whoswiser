import { env, exports } from "cloudflare:workers";
import { evictDurableObject } from "cloudflare:test";
import { expect, it } from "vitest";
import {
  ANSWER_TIME_MS, CATEGORIES, MAX_SAVED_QUIZZES, MIXED_CATEGORY, QuizQuestionSchema, RoomViewSchema, TOPIC_INTRO_MS,
  YEAR_QUIZ_SIZE, advanceRoom, cancelRoom, createRoom, joinRoom, rematchRoom, selectRoomQuiz, type RoomView, type SavedQuiz,
} from "@whoswiser/shared";
import { bankSv } from "../src/catalog";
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

it("accepts a host's exact year count only in the lobby and defaults to 20 for older apps", async () => {
  const host = await Player.guest("Eli");
  const other = await Player.guest("Max");
  const { code } = await host.call<RoomView>("POST", "/rooms", { play: true });
  const path = "/rooms/" + code;
  const choose = { game: 1, quizId: "2026" };
  expect(await host.call("POST", path + "/quiz", choose)).toMatchObject({ total: 20 });
  for (const count of [1, 13, 50]) {
    expect(await host.call("POST", path + "/quiz", { ...choose, count })).toMatchObject({ total: count });
  }
  for (const count of [0, -1, 51, 2.5, "12", null]) {
    expect((await host.raw("POST", path + "/quiz", { ...choose, count })).status).toBe(400);
  }
  for (const quizId of [null, crypto.randomUUID()]) {
    expect((await host.raw("POST", path + "/quiz", { game: 1, quizId, count: 2 })).status).toBe(400);
  }
  expect((await other.raw("POST", path + "/quiz", { ...choose, count: 1 })).status).toBe(401);
  await evictDurableObject(roomStub(env, code));
  const first = await host.call<RoomView>("POST", path + "/next", { game: 1, index: -1 });
  expect(first).toMatchObject({ total: 50, question: { total: 50, index: 0 } });
  expect(first).not.toHaveProperty("yearSeen");
  expect(first.question).not.toHaveProperty("yearIndex");
  expect((await host.raw("POST", path + "/quiz", { ...choose, count: 13 })).status).toBe(409);
});

it("serves the same year quiz in both languages and keeps answers and sources off the TV until reveal", async () => {
  const host = await Player.guest("Ella");
  const { code } = await host.call<RoomView>("POST", "/rooms", { play: true });
  const path = "/rooms/" + code;
  const seat = "a".repeat(64);
  const room = roomStub(env, code);
  await room.join(seat, "Li", "en");
  const view = await host.call<RoomView>("POST", path + "/quiz", { game: 1, quizId: "2026", count: 13 });
  expect(view).toMatchObject({ quiz: { kind: "2026", title: "Året 2026" }, total: 13 });
  expect(view.voting).toBeUndefined();
  const first = await host.call<RoomView>("POST", path + "/next", { game: 1, index: -1 });
  const item = year.find(q => q.sv.text === first.question!.question)!;
  const guest = await room.view(seat);
  expect(guest).toMatchObject({ ok: true, value: { quiz: { title: "2026 in review" }, question: { question: item.en.text, total: 13 } } });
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

it("uses up the year pack across rematches and cancellations without repeating within a round", () => {
  const room = createRoom("ABC234", "host", bankSv, new Set(), Math.random, 0);
  joinRoom(room, "host", "Eli");
  const played: string[] = [];
  for (const [count, play] of [[50, 3], [12, 12], [40, 40], [50, 50]] as const) {
    selectRoomQuiz(room, "host", prepareQuiz("2026", "sv", count, room.yearSeen));
    expect(new Set(room.questions.map(q => q.question)).size).toBe(count);
    for (let i = 0; i < play; i++) {
      advanceRoom(room, "host", i - 1, room.startsAt + ANSWER_TIME_MS);
      played.push(room.questions[i]!.question);
    }
    if (play < count) {
      cancelRoom(room, "host", room.game!, bankSv, new Set(), Math.random, room.startsAt);
    } else {
      advanceRoom(room, "host", play - 1, room.startsAt + ANSWER_TIME_MS);
      rematchRoom(room, "host", room.game!, bankSv, new Set(), Math.random, room.startsAt);
    }
  }
  expect(new Set(played.slice(0, 50)).size).toBe(50);
  expect(new Set(played.slice(50, 100)).size).toBe(50);
});

it("includes 50 sourced bilingual questions with aligned answers in either host language", () => {
  expect(year).toHaveLength(YEAR_QUIZ_SIZE);
  expect(new Set(year.map(q => q.source)).size).toBe(YEAR_QUIZ_SIZE);
  for (const lang of ["en", "sv"] as const) {
    const other = lang === "en" ? "sv" : "en";
    const { questions } = prepareQuiz("2026", lang, YEAR_QUIZ_SIZE);
    expect(new Set(questions.map(q => q.question)).size).toBe(YEAR_QUIZ_SIZE);
    questions.forEach(q => {
      const item = year[q.yearIndex!]!;
      QuizQuestionSchema.parse({ ...item[lang], correct: item.correct });
      expect(q.question).toBe(item[lang].text);
      expect(q.translation?.question).toBe(item[other].text);
      expect([MIXED_CATEGORY, ...CATEGORIES.map(c => c.sv)]).toContain(q.category);
      expect(new URL(item.source).protocol).toBe("https:");
      expect(q.options[q.answer]).toBe(item[lang].choices[item.correct]);
      expect(q.translation?.options[q.answer]).toBe(item[other].choices[item.correct]);
      q.options.forEach((choice, i) => expect(q.translation?.options[i]).toBe(item[other].choices[item[lang].choices.indexOf(choice)]));
    });
  }
});
