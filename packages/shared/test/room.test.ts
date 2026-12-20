import { expect, it } from "vitest";
import {
  ANSWER_TIME_MS, TOPIC_INTRO_MS, MIXED_CATEGORY, ROOM_LIFETIME_MS, RoomViewSchema,
  advanceRoom, cancelRoom, createRoom, createRng, joinRoom, rematchRoom, removeRoomGuest, roomAnswer, roomPersonalView, roomView, setHostParticipation, voteRoom,
  type Room,
} from "../src";
import { makeBank } from "./helpers";

it("keeps timings private, shares tied awards and forgets leavers and previous games", () => {
  const bank = makeBank();
  const rng = createRng(7);
  const room = createRoom("ABC234", "host", bank, new Set(), rng, 0);
  joinRoom(room, "a", "Sam");
  joinRoom(room, "b", "Kim");
  voteRoom(room, "a", { categories: [], count: 2 });
  advanceRoom(room, "host", -1, 0, { bank, rng });
  for (const [i, winner, other] of [[0, "a", "b"], [1, "b", "a"]] as const) {
    const right = room.questions[i]!.answer;
    roomAnswer(room, other, i, (right + 1) % 4, room.startsAt + 5);
    roomAnswer(room, winner, i, right, room.startsAt + 200);
    expect(roomAnswer(room, winner, i, right, room.startsAt + 800)).toBe(false);
    expect(roomView(room, room.startsAt + 800, winner)).not.toHaveProperty("awards");
    expect(JSON.stringify(roomView(room, room.startsAt + 800))).not.toContain("fastestMs");
    advanceRoom(room, "host", i, room.startsAt + 900);
  }
  const final = RoomViewSchema.parse(roomView(room, room.startsAt));
  expect(final.awards).toEqual([
    { kind: "fastest", value: 200, names: ["Sam", "Kim"] },
    { kind: "upset", value: 1, names: ["Sam", "Kim"] },
  ]);
  removeRoomGuest(room, "b", { type: "leave" }, bank, new Set(), rng, room.startsAt);
  expect(roomView(room, room.startsAt).awards?.map(a => a.names)).toEqual([["Sam"], ["Sam"]]);
  rematchRoom(room, "host", 1, bank, new Set(), rng, room.startsAt);
  expect(roomView(room, room.startsAt)).not.toHaveProperty("awards");
  voteRoom(room, "a", { categories: [], count: 1 });
  advanceRoom(room, "host", -1, 5000, { bank, rng });
  advanceRoom(room, "host", 0, room.startsAt + ANSWER_TIME_MS);
  expect(roomView(room, room.startsAt).awards).toEqual([]);
});

it("never treats a timeout as a competing guess or reveals a speed after a wrong answer", () => {
  const bank = makeBank();
  const rng = createRng(5);
  const room = createRoom("ABC234", "host", bank, new Set(), rng, 0);
  joinRoom(room, "a", "Sam");
  joinRoom(room, "b", "Kim");
  voteRoom(room, "a", { categories: [], count: 1 });
  advanceRoom(room, "host", -1, 0, { bank, rng });
  roomAnswer(room, "a", 0, room.questions[0]!.answer, room.startsAt + 2234);
  advanceRoom(room, "host", 0, room.startsAt + ANSWER_TIME_MS);
  expect(roomView(room, room.startsAt).awards).toEqual([{ kind: "fastest", value: 2234, names: ["Sam"] }]);
});

it("carries only the answering player's original response time across snapshots", () => {
  const room = createRoom("ABC234", "host", makeBank(), new Set(), createRng(7), 0);
  joinRoom(room, "a", "Sam");
  joinRoom(room, "b", "Kim");
  advanceRoom(room, "host", -1, 100);
  const start = room.startsAt;
  const right = room.questions[0]!.answer;
  const wrong = (right + 1) % 4;
  roomAnswer(room, "a", 0, wrong, start);
  expect(roomAnswer(room, "a", 0, wrong, start + 35)).toBe(false);
  const locked = RoomViewSchema.parse(roomView(room, start + 40, "a"));
  expect(locked).toMatchObject({ yourElapsedMs: 0, yourAnswerCorrect: false });
  // Broadcast takes the mover's private view as input, then builds each recipient.
  expect(roomPersonalView(room, locked)).not.toHaveProperty("yourElapsedMs");
  expect(roomPersonalView(room, locked, room.players[1])).not.toHaveProperty("yourElapsedMs");
  roomAnswer(room, "b", 0, right, start + 1973);
  const reveal = roomView(room, start + 2100, "b");
  expect(reveal.yourElapsedMs).toBe(1973);
  expect(roomPersonalView(room, reveal, room.players[0]).yourElapsedMs).toBe(0);
  expect(roomPersonalView(room, reveal)).not.toHaveProperty("yourElapsedMs");
  expect(reveal.players.every(p => !("elapsedMs" in p))).toBe(true);
  const restored = structuredClone(room);
  expect(roomView(restored, start + 3200, "b").yourElapsedMs).toBe(1973);
  delete restored.players[1]!.elapsedMs;
  expect(roomView(restored, start + 3200, "b")).not.toHaveProperty("yourElapsedMs");
  advanceRoom(room, "host", 0, start + 3300);
  expect(room.players.every(p => p.elapsedMs === undefined)).toBe(true);
  expect(roomView(room, room.startsAt + ANSWER_TIME_MS, "a")).not.toHaveProperty("yourElapsedMs");
});

it("locks answers, hides points during play and reveals even if a phone disconnects", () => {
  const bank = makeBank(1, 11);
  const room = createRoom("ABC234", "host", bank, new Set(["c0q0"]), createRng(7), 0);
  expect(room.questions.map((q) => q.question)).not.toContain(bank.byId.get("c0q0")!.question);
  joinRoom(room, "1", "Åke");
  joinRoom(room, "2", "Maja");
  advanceRoom(room, "host", -1, 100);
  const right = room.questions[0]!.answer;
  expect(room.startsAt).toBe(100 + TOPIC_INTRO_MS);
  expect(roomView(room, 100).question).toMatchObject({ startsAt: room.startsAt, serverNow: 100, timeLimitMs: ANSWER_TIME_MS });
  expect(() => roomAnswer(room, "1", 0, right, room.startsAt - 1)).toThrow("no_open_question");
  expect(roomView(room, room.startsAt).answered).toBe(0);
  roomAnswer(room, "1", 0, right, room.startsAt);
  roomAnswer(room, "1", 0, right, room.startsAt + 20);
  expect(() => roomAnswer(room, "1", 0, (right + 1) % 4, room.startsAt + 30)).toThrow();
  expect(roomView(room, room.startsAt + 50, "1")).toMatchObject({ choice: right, yourAnswerCorrect: true, correctChoice: null });
  expect(roomView(room, room.startsAt + 50, "2")).toMatchObject({ choice: null, yourAnswerCorrect: null, correctChoice: null });
  expect(roomView(room, room.startsAt + 50)).toMatchObject({
    phase: "question", answered: 1, correctChoice: null, you: null, choice: null, yourAnswerCorrect: null,
    players: [{ name: "Åke", score: 0 }, { name: "Maja", score: 0 }],
  });
  const end = room.startsAt + ANSWER_TIME_MS;
  expect(roomView(room, end - 1).phase).toBe("question");
  expect(roomView(room, end)).toMatchObject({ phase: "reveal", correctChoice: right });
  expect(() => roomAnswer(room, "2", 0, right, end)).toThrow();
  advanceRoom(room, "host", 0, end + 1);
  expect(roomView(room, end + 2, "1")).toMatchObject({
    phase: "question", index: 1, you: "Åke", choice: null, answered: 0, yourAnswerCorrect: null,
    players: [{ name: "Åke", score: 1 }, { name: "Maja", score: 0 }],
  });
  roomAnswer(room, "1", 1, (room.questions[1]!.answer + 1) % 4, room.startsAt + 2);
  expect(roomView(room, room.startsAt + 3, "1")).toMatchObject({ yourAnswerCorrect: false, correctChoice: null });
});

it("keeps facts private until locking, reveals timeouts and clears everyone's picks for the next question", () => {
  const host = { id: "host", name: "Liv" };
  const room = createRoom("ABC234", host.id, makeBank(2, 6), new Set(), createRng(7), 0);
  expect(setHostParticipation(room, host, true)).toBe(true);
  expect(setHostParticipation(room, host, true)).toBe(false);
  expect(setHostParticipation(room, host, false)).toBe(true);
  expect(room.players).toHaveLength(0);
  joinRoom(room, "guest", "Sam");
  setHostParticipation(room, host, true);
  advanceRoom(room, host.id, -1, 100);
  expect(() => setHostParticipation(room, host, false)).toThrow();
  const right = room.questions[0]!.answer;
  roomAnswer(room, host.id, 0, right, room.startsAt + 10);
  expect(roomView(room, room.startsAt + 20, host.id).details?.explanation).toBe("Because.");
  for (const ticket of [undefined, "guest"]) {
    const waiting = roomView(room, room.startsAt + 50, ticket);
    expect(waiting).not.toHaveProperty("details");
    expect(waiting.players.every((p) => !("choice" in p))).toBe(true);
  }
  const end = room.startsAt + ANSWER_TIME_MS;
  const revealed = roomView(room, end);
  expect(revealed.details?.explanation).toBe("Because.");
  expect(revealed.players).toEqual([
    { name: "Liv", score: 1, choice: right }, { name: "Sam", score: 0, choice: null },
  ]);
  advanceRoom(room, host.id, 0, end + 1);
  const next = roomView(room, end + 2, host.id);
  expect(next).not.toHaveProperty("details");
  expect(next.players.every((p) => !("choice" in p))).toBe(true);
  expect(next.choice).toBeNull();
});

it("keeps one private editable ballot per participant and drops it when the host sits out", () => {
  const host = { id: "host", name: "Liv" };
  const room = createRoom("ABC234", host.id, makeBank(), new Set(), createRng(8), 0);
  const snapshot = room.questions;
  const mine = { categories: ["Cat 2", "Cat 4"], count: 7 };
  const theirs = { categories: ["Cat 2"], count: null };
  const blank = { categories: [], count: null };
  joinRoom(room, "guest", "Sam");
  expect(() => voteRoom(room, host.id, mine)).toThrow("unauthorized");
  setHostParticipation(room, host, true);
  expect(voteRoom(room, host.id, blank)).toBe(false);
  expect(voteRoom(room, host.id, mine)).toBe(true);
  expect(voteRoom(room, host.id, mine)).toBe(false);
  expect(voteRoom(room, host.id, { ...mine, categories: [...mine.categories].reverse() })).toBe(false);
  expect(voteRoom(room, "guest", theirs)).toBe(true);
  const hostView = roomView(room, 1, host.id);
  expect(RoomViewSchema.parse(hostView)).toMatchObject({
    total: 7, voting: {
      mine, voters: 2, leaders: [{ category: "Cat 2", votes: 2 }, { category: "Cat 4", votes: 1 }],
    },
  });
  const display = roomPersonalView(room, hostView);
  expect(display.voting?.mine).toBeNull();
  expect(display.players).toEqual([{ name: "Sam", score: 0 }, { name: "Liv", score: 0 }]);
  expect(display.voting).not.toHaveProperty("blocked");
  expect(roomPersonalView(room, hostView, room.players[0]).voting?.mine).toEqual(theirs);
  expect(roomPersonalView(room, display, room.players[1]).voting?.mine).toEqual(mine);
  expect(voteRoom(room, "guest", { categories: [], count: 13 })).toBe(true);
  expect(roomView(room, 1).voting?.leaders.every(({ votes }) => votes === 1)).toBe(true);
  expect(voteRoom(room, "guest", blank)).toBe(true);
  expect(voteRoom(room, "guest", blank)).toBe(false);
  expect(roomView(room, 1, "guest").voting).toMatchObject({ voters: 1, mine: null });
  setHostParticipation(room, host, false);
  expect(roomView(room, 1)).toMatchObject({ total: 10, voting: { voters: 0, leaders: [] } });
  advanceRoom(room, host.id, -1, 2);
  expect(room.questions).toBe(snapshot);
});

it("resolves ties in stored category order and draws evenly from exactly the three leaders", () => {
  const bank = makeBank(5, 13);
  const room = createRoom("ABC234", "host", bank, new Set(), createRng(19), 0);
  const categories = roomView(room, 1).voting!.categories.slice(1);
  for (const ticket of ["1", "2", "3", "4"]) joinRoom(room, ticket, "Spelare " + ticket);
  voteRoom(room, "1", { categories: categories.slice(2).reverse(), count: 18 });
  voteRoom(room, "2", { categories: categories.slice(0, 2).reverse(), count: 6 });
  expect(roomView(room, 1).total).toBe(6); // closest to ten
  voteRoom(room, "3", { categories: [], count: 14 });
  expect(roomView(room, 1).total).toBe(6); // equally close, lower number
  voteRoom(room, "4", { categories: [], count: 14 });
  const winners = categories.slice(0, 3);
  const resumed: Room = JSON.parse(JSON.stringify(room));
  expect(roomView(resumed, 2)).toMatchObject({
    total: 14, voting: { voters: 4, leaders: winners.map((category) => ({ category, votes: 1 })) },
  });
  advanceRoom(resumed, "host", -1, 3, { bank, rng: createRng(3) });
  const started = roomView(resumed, 4, "1");
  expect(started).toMatchObject({ total: 14, phase: "question", question: { total: 14 } });
  expect(started).not.toHaveProperty("voting");
  expect(resumed).not.toHaveProperty("voting");
  expect(resumed.players.every((player) => !player.vote)).toBe(true);
  expect(resumed.questions.map((q) => q.category)).toEqual(Array.from({ length: 14 }, (_, i) => winners[i % 3]));
  expect(new Set(resumed.questions.map((q) => q.question)).size).toBe(14);
  expect(resumed.questions.every((q) => q.options[q.answer] === "right")).toBe(true);
  expect(() => voteRoom(resumed, "1", { categories: [], count: 17 })).toThrow("not_your_turn");
});

it("gives Blandat priority on a tie, never combines it with specific categories and accepts count-only votes", () => {
  const bank = makeBank(4, 5);
  const room = createRoom("ABC234", "host", bank, new Set(), createRng(3), 0);
  for (const ticket of ["1", "2", "3"]) joinRoom(room, ticket, "Spelare " + ticket);
  voteRoom(room, "1", { categories: [MIXED_CATEGORY], count: null });
  voteRoom(room, "2", { categories: ["Cat 1"], count: null });
  expect(roomView(room, 1)).toMatchObject({
    total: 10, voting: { leaders: [{ category: MIXED_CATEGORY, votes: 1 }] },
  });
  voteRoom(room, "3", { categories: ["Cat 1", "Cat 3"], count: 17 });
  expect(roomView(room, 1).voting?.leaders).toEqual([{ category: "Cat 1", votes: 2 }, { category: "Cat 3", votes: 1 }]);
  voteRoom(room, "3", { categories: [], count: 17 });
  expect(roomView(room, 1)).toMatchObject({ total: 17, voting: { leaders: [{ category: MIXED_CATEGORY, votes: 1 }] } });
  advanceRoom(room, "host", -1, 2, { bank, rng: createRng(6) });
  expect(room.questions).toHaveLength(17);
  expect(new Set(room.questions.map((q) => q.category)).size).toBe(4);
});

it("excludes quarantined questions from the ballot, the winning category and the mixed fallback", () => {
  const bank = makeBank(4, 6);
  const blocked = new Set(["c0q0", "retired", ...bank.byCategory.get("Cat 3")!.map((q) => q.id)]);
  const room = createRoom("ABC234", "host", bank, blocked, createRng(3), 0);
  joinRoom(room, "1", "Liv");
  const voting = roomView(room, 1).voting!;
  expect(voting.categories[0]).toBe(MIXED_CATEGORY);
  expect(voting.categories.slice(1).sort()).toEqual(["Cat 0", "Cat 1", "Cat 2"]);
  expect(voting.counts).toEqual([5, 10, 15]);
  expect(voting.maxCount).toBe(17);
  const valid = { categories: ["Cat 0"], count: 17 };
  voteRoom(room, "1", valid);
  for (const categories of [["Cat 3"], ["Other"], ["Cat 0", "Cat 0"], [MIXED_CATEGORY, "Cat 1"]]) {
    expect(() => voteRoom(room, "1", { categories, count: null })).toThrow("bad_request");
  }
  for (const count of [0, -1, 1.5, 18, NaN]) expect(() => voteRoom(room, "1", { categories: [], count })).toThrow("bad_request");
  expect(roomView(room, 1, "1").voting?.mine).toEqual(valid);
  advanceRoom(room, "host", -1, 2, { bank, rng: createRng(6) });
  expect(room.questions.slice(0, 5).every((q) => q.category === "Cat 0")).toBe(true);
  expect(room.questions.map((q) => q.question).sort()).toEqual(
    bank.all.filter((q) => !blocked.has(q.id)).map((q) => q.question).sort(),
  );
});

it("offers all 24 categories and caps custom lengths at the room lifetime", () => {
  const bank = makeBank(24, 31);
  const room = createRoom("ABC234", "host", bank, new Set(), createRng(4), 0);
  joinRoom(room, "1", "Liv");
  const voting = roomView(room, 1).voting!;
  expect(voting.categories).toHaveLength(25);
  expect(voting.categories).toEqual(expect.arrayContaining([...bank.categories]));
  expect(voting.counts).toEqual([5, 10, 15, 20]);
  expect(voting.maxCount).toBe(Math.floor(ROOM_LIFETIME_MS / (TOPIC_INTRO_MS + ANSWER_TIME_MS)));
  expect(() => voteRoom(room, "1", { categories: bank.categories.slice(0, 4), count: null })).toThrow("bad_request");
  expect(() => voteRoom(room, "1", { categories: [], count: voting.maxCount + 1 })).toThrow("bad_request");
  for (const count of [1, voting.maxCount]) {
    voteRoom(room, "1", { categories: [], count });
    expect(roomView(room, 1)).toMatchObject({ total: count, voting: { leaders: [] } });
    const copy: Room = JSON.parse(JSON.stringify(room));
    advanceRoom(copy, "host", -1, 2, { bank, rng: createRng(5) });
    expect(copy.questions).toHaveLength(count);
    expect(new Set(copy.questions.map((q) => q.question)).size).toBe(count);
  }
});

it("starts a lobby saved before voting was introduced with its original questions", () => {
  const room = createRoom("ABC234", "host", makeBank(), new Set(), createRng(3), 0);
  delete room.voting;
  delete room.game;
  const snapshot = room.questions;
  joinRoom(room, "1", "Liv");
  expect(roomView(room, 1)).not.toHaveProperty("voting");
  expect(() => voteRoom(room, "1", { categories: [], count: 5 })).toThrow("not_your_turn");
  advanceRoom(room, "host", -1, 2);
  expect(room.questions).toBe(snapshot);
  expect(roomView(room, 3)).toMatchObject({ game: 1, total: 10, phase: "question" });
});

it("keeps all seats and starts a fresh lobby only after the host finishes the previous game", () => {
  const bank = makeBank(3, 10);
  const rng = createRng(4);
  const host = { id: "host", name: "Liv" };
  const room = createRoom("ABC234", host.id, bank, new Set(), rng, 0);
  const blocked = new Set(bank.byCategory.get("Cat 0")!.map((q) => q.id));
  const again = (game: number, user = host.id) => rematchRoom(room, user, game, bank, blocked, rng, 900);
  setHostParticipation(room, host, true);
  joinRoom(room, "guest", "Sam");
  voteRoom(room, "guest", { categories: ["Cat 0"], count: 1 });
  expect(roomView(room, 0)).toMatchObject({ game: 1, total: 1 });
  expect(() => again(0)).toThrow("wrong_question");
  expect(() => again(1)).toThrow("not_your_turn");
  advanceRoom(room, host.id, -1, 10, { bank, rng });
  expect(() => again(1)).toThrow("not_your_turn");
  const first = room.questions[0]!;
  const start = room.startsAt;
  roomAnswer(room, host.id, 0, first.answer, start + 10);
  roomAnswer(room, "guest", 0, first.answer, start + 20);
  expect(() => again(1)).toThrow("not_your_turn");
  advanceRoom(room, host.id, 0, start + 30);
  const finished = roomView(room, start + 40);
  expect(finished).toMatchObject({ phase: "finished", game: 1, players: [{ score: 1 }, { score: 1 }] });
  expect(() => again(1, "guest")).toThrow("unauthorized");
  expect(() => again(2)).toThrow("wrong_question");
  expect(roomView(room, start + 40)).toEqual(finished);

  expect(again(1)).toBe(true);
  expect(room).toMatchObject({
    code: "ABC234", host: host.id, expiresAt: 900 + ROOM_LIFETIME_MS, startsAt: 0, index: -1,
  });
  expect(room.players).toEqual([
    { name: "Liv", ticket: host.id, score: 0, choice: null }, { name: "Sam", ticket: "guest", score: 0, choice: null },
  ]);
  expect(room.questions).toHaveLength(10);
  expect(room.questions.every((q) => q.category !== "Cat 0")).toBe(true);
  const lobby = RoomViewSchema.parse(roomView(room, 901, "guest"));
  expect(lobby).toMatchObject({
    game: 2, phase: "lobby", total: 10, answered: 0, you: "Sam", choice: null, yourAnswerCorrect: null,
    question: null, correctChoice: null, voting: { mine: null, voters: 0, leaders: [], maxCount: 20 },
  });
  expect(lobby.voting!.categories).not.toContain("Cat 0");
  expect(roomView(room, 901, host.id).you).toBe("Liv");
  expect(joinRoom(room, "guest", "Sam")).toBe(false);
  const vote = { categories: [], count: 1 };
  voteRoom(room, "guest", vote);
  const beforeRetry = JSON.stringify(room);
  expect(() => again(1, "guest")).toThrow("unauthorized");
  expect(rematchRoom(room, host.id, 1, bank, new Set(), rng, 2_000)).toBe(false);
  expect(JSON.stringify(room)).toBe(beforeRetry);
  expect(() => again(2)).toThrow("not_your_turn");

  advanceRoom(room, host.id, -1, 2_001, { bank, rng });
  expect(() => again(1)).toThrow("wrong_question");
  advanceRoom(room, host.id, 0, room.startsAt + ANSWER_TIME_MS);
  expect(() => again(1)).toThrow("wrong_question");
  expect(rematchRoom(room, host.id, 2, bank, blocked, rng, 25_000)).toBe(true);
  expect(roomView(room, 25_001)).toMatchObject({ game: 3, phase: "lobby", voting: { voters: 0 } });
  expect(() => again(1)).toThrow("wrong_question");
});

it("replays a legacy finished room without adding a host who was only presenting", () => {
  const bank = makeBank();
  const room = createRoom("ABC234", "host", bank, new Set(), createRng(5), 0);
  joinRoom(room, "guest", "Maj");
  delete room.game;
  delete room.voting;
  room.index = room.questions.length;
  expect(roomView(room, 1)).toMatchObject({ phase: "finished", game: 1 });
  expect(rematchRoom(room, "host", 1, bank, new Set(), createRng(7), 2)).toBe(true);
  expect(roomView(room, 3, "host")).toMatchObject({
    game: 2, phase: "lobby", you: null, players: [{ name: "Maj", score: 0 }], voting: { voters: 0 },
  });
  expect(roomView(room, 3, "guest").you).toBe("Maj");
});

it.each(["question", "reveal"])("cancels a %s back to a clean lobby, preserving the host alias and guest tickets", (phase) => {
  const bank = makeBank(3, 10);
  const rng = createRng(7);
  const host = { id: "host", name: "Liv" };
  const room = createRoom("ABC234", host.id, bank, new Set(), rng, 0);
  const cancel = (game: number, user = host.id) => cancelRoom(room, user, game, bank, new Set(), rng, 2_500);
  setHostParticipation(room, host, true, "Mira");
  setHostParticipation(room, host, false);
  joinRoom(room, "guest", "Sam");
  voteRoom(room, "guest", { categories: ["Cat 0"], count: 2 });
  expect(() => cancel(1)).toThrow("not_your_turn");
  advanceRoom(room, host.id, -1, 10, { bank, rng });
  roomAnswer(room, "guest", 0, room.questions[0]!.answer, room.startsAt);
  advanceRoom(room, host.id, 0, room.startsAt + 1);
  if (phase === "reveal") roomAnswer(room, "guest", 1, 0, room.startsAt);
  expect(roomView(room, room.startsAt + 1).phase).toBe(phase);
  expect(() => cancel(1, "guest")).toThrow("unauthorized");
  expect(() => cancel(2)).toThrow("wrong_question");
  expect(cancel(1)).toBe(true);
  expect(room).toMatchObject({
    game: 2, code: "ABC234", index: -1, startsAt: 0, hostName: "Mira", expiresAt: 2_500 + ROOM_LIFETIME_MS,
    players: [{ name: "Sam", ticket: "guest", score: 0, choice: null }],
  });
  expect(roomView(room, 2_501, "guest")).toMatchObject({
    phase: "lobby", total: 10, you: "Sam", answered: 0, choice: null, yourAnswerCorrect: null,
    question: null, correctChoice: null, voting: { voters: 0, leaders: [], mine: null },
  });
  expect(roomView(room, 2_501, host.id).you).toBeNull();
  voteRoom(room, "guest", { categories: [], count: 1 });
  expect(() => cancel(1, "guest")).toThrow("unauthorized");
  expect(() => rematchRoom(room, host.id, 1, bank, new Set(), rng, 2_502)).toThrow("wrong_question");
  expect(cancel(1)).toBe(false);
  expect(roomView(room, 2_503).voting?.voters).toBe(1);
  setHostParticipation(room, host, true);
  expect(roomView(room, 2_503, host.id).you).toBe("Mira");
  advanceRoom(room, host.id, -1, 2_510, { bank, rng });
  expect(() => cancel(1)).toThrow("wrong_question");
  advanceRoom(room, host.id, 0, room.startsAt + ANSWER_TIME_MS);
  expect(() => cancel(2)).toThrow("not_your_turn");
});

it("removes precisely one guest and their ballot, answer and points without exposing the other choices", () => {
  const bank = makeBank(3, 10);
  const rng = createRng(7);
  const room = createRoom("ABC234", "host", bank, new Set(), rng, 0);
  const kick = (name: string, actor = room.host) => removeRoomGuest(room, actor, { type: "kick", name }, bank, new Set(), rng, 100);
  const leave = (ticket: string) => removeRoomGuest(room, ticket, { type: "leave" }, bank, new Set(), rng, 100);
  joinRoom(room, "host", "Liv");
  joinRoom(room, "a", "Maj");
  joinRoom(room, "b", "Sam");
  joinRoom(room, "c", "Kim");
  voteRoom(room, "c", { categories: ["Cat 0"], count: 3 });
  expect(() => kick("Liv")).toThrow("Du kan inte ta bort dig själv.");
  expect(() => kick("sam")).toThrow("not_found");
  expect(() => kick("Sam", "a")).toThrow("unauthorized");
  expect(() => leave("host")).toThrow("unauthorized");
  expect(() => leave("unknown")).toThrow("unauthorized");
  expect(leave("c")).toBe("c");
  expect(roomView(room, 101)).toMatchObject({ game: 1, total: 10, voting: { voters: 0, leaders: [] } });
  joinRoom(room, "d", "Kim");
  advanceRoom(room, room.host, -1, 110);
  const right = room.questions[0]!.answer;
  roomAnswer(room, room.host, 0, right, room.startsAt + 5);
  roomAnswer(room, "a", 0, right, room.startsAt + 5);
  expect(kick("Maj")).toBe("a");
  expect(roomView(room, room.startsAt + 6)).toMatchObject({ phase: "question", answered: 1, correctChoice: null });
  expect(roomView(room, room.startsAt + 6, "b")).not.toHaveProperty("details");
  expect(roomView(room, room.startsAt + 6, "a").you).toBeNull();
  expect(() => roomAnswer(room, "a", 0, right, room.startsAt + 6)).toThrow("unauthorized");
  roomAnswer(room, "b", 0, right, room.startsAt + 7);
  expect(leave("d")).toBe("d");
  expect(roomView(room, room.startsAt + 8)).toMatchObject({
    phase: "reveal", answered: 2, correctChoice: right,
    players: [{ name: "Liv", score: 1 }, { name: "Sam", score: 1 }],
  });
  expect(kick("Sam")).toBe("b");
  expect(roomView(room, room.startsAt + 9)).toMatchObject({ phase: "reveal", players: [{ name: "Liv", score: 1 }] });
});

it.each(["question", "reveal"])("resets an empty %s to a fresh playable lobby", (phase) => {
  const bank = makeBank(3, 10);
  const rng = createRng(7);
  const room = createRoom("ABC234", "host", bank, new Set(), rng, 0);
  joinRoom(room, "a", "Maj");
  advanceRoom(room, room.host, -1, 10);
  const start = room.startsAt;
  if (phase === "reveal") roomAnswer(room, "a", 0, 0, start + 10);
  expect(removeRoomGuest(room, "a", { type: "leave" }, bank, new Set(), rng, start + 20)).toBe("a");
  expect(roomView(room, start + 21)).toMatchObject({
    game: 2, phase: "lobby", players: [], voting: { voters: 0 }, question: null, correctChoice: null,
  });
  expect(() => cancelRoom(room, room.host, 1, bank, new Set(), rng, start + 22)).toThrow("wrong_question");
  joinRoom(room, "b", "Sam");
  advanceRoom(room, room.host, -1, start + 30);
  expect(roomView(room, start + 31)).toMatchObject({ phase: "question", players: [{ name: "Sam" }] });
});
