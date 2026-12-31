import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { RoomView } from "@whoswiser/shared";
import { connectRoom } from "../src/room/connection";

const code = "ABC234";
const ticket = "a".repeat(64);
const identify = JSON.stringify({ type: "guest", ticket, mapSupport: true });
const answer = { type: "answer", game: 1, index: 0, choice: 2 } as const;
const lobby: RoomView = {
  code, game: 1, index: -1, serverNow: 1, phase: "lobby", players: [], total: 3, answered: 0,
  question: null, you: "Mira", choice: null, correctChoice: null, yourAnswerCorrect: null,
};
const question: RoomView = {
  ...lobby, index: 0, phase: "question", serverNow: 2,
  question: {
    round: 0, index: 0, total: 3, category: "Musik", topic: "Pop", question: "Vilken låt?",
    options: ["A", "B", "C", "D"], startsAt: 1, serverNow: 2, timeLimitMs: 20000,
  },
};

const sockets: Socket[] = [];
class Socket {
  static OPEN = 1;
  static CLOSING = 2;
  readyState = 0;
  sent: string[] = [];
  onopen?: () => void;
  onclose?: (event: { code: number }) => Promise<void>;
  onmessage?: (event: { data: string }) => void;
  constructor() { sockets.push(this); }
  open() { this.readyState = 1; this.onopen?.(); }
  send(text: string) { this.sent.push(text); }
  frame(view: RoomView) { this.onmessage?.({ data: JSON.stringify(view) }); }
  close() { this.readyState = 3; }
  drop(code = 1006) { this.close(); return this.onclose?.({ code }); }
}

function open(view: RoomView, tv = false) {
  const callbacks = {
    show: vi.fn(), onPending: vi.fn(), notice: vi.fn(), expired: vi.fn(), unauthorized: vi.fn(), removed: vi.fn(),
  };
  const room = connectRoom({ code, ticket: tv ? undefined : ticket, ...callbacks });
  const first = sockets[0]!;
  first.open();
  first.frame(view);
  return { room, first, ...callbacks };
}

function visible(value: boolean) {
  Object.assign(document, { visibilityState: value ? "visible" : "hidden" });
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
  vi.useFakeTimers();
  sockets.length = 0;
  vi.stubGlobal("window", Object.assign(new EventTarget(), { setTimeout, navigator: { onLine: true } }));
  vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
  vi.stubGlobal("location", { origin: "https://whoswiser.com" });
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("leaves a healthy lobby quiet and restores the same seat immediately after sleep", () => {
  const { first, show } = open(lobby);
  vi.advanceTimersByTime(600_000);
  visible(false);
  vi.advanceTimersByTime(45_000);
  expect(sockets).toHaveLength(1);
  expect(first.sent).toEqual([identify]);
  visible(true);
  expect(first.readyState).toBe(3);
  const second = sockets[1]!;
  second.open();
  expect(second.sent).toEqual([identify]);
  second.frame(question);
  first.frame(lobby);
  second.frame(lobby);
  expect(show).toHaveBeenCalledTimes(2);
  expect(show).toHaveBeenLastCalledWith(question, true);
  expect(fetch).not.toHaveBeenCalled();
});

it("coalesces browser and Cast visibility events and replaces a half-open connection", () => {
  const { first, room } = open({ ...lobby, you: null }, true);
  room.castVisibility(false);
  visible(false);
  room.castVisibility(true);
  expect(first.sent).toEqual([]);
  visible(true);
  expect(first.sent).toEqual(["ping"]);
  vi.advanceTimersByTime(1600);
  expect(sockets).toHaveLength(2);
  sockets[1]!.open();
  sockets[1]!.frame({ ...lobby, you: null });
  room.castVisibility(false);
  vi.advanceTimersByTime(20_000);
  room.castVisibility(true);
  expect(sockets).toHaveLength(3);
  expect(sockets[1]!.sent).toEqual([]);
});

it("holds just the first answer through a network loss and checks for a saved choice before replay", () => {
  const { first, room, onPending } = open(question);
  window.dispatchEvent(new Event("offline"));
  room.send(answer);
  room.send({ ...answer, choice: 1 });
  vi.advanceTimersByTime(2000);
  expect(first.sent).toEqual([identify]);
  expect(sockets).toHaveLength(1);
  window.dispatchEvent(new Event("online"));
  const second = sockets[1]!;
  second.open();
  expect(second.sent).toEqual([identify]);
  second.frame({ ...question, serverNow: 2020 });
  expect(second.sent).toEqual([identify, JSON.stringify(answer)]);
  second.frame({ ...question, serverNow: 2050, choice: 2 });
  expect(onPending).toHaveBeenLastCalledWith(undefined);
  expect(fetch).not.toHaveBeenCalled();
});

it("recovers if the online event was missed while the phone was asleep", () => {
  const { first } = open(question);
  visible(false);
  window.dispatchEvent(new Event("offline"));
  vi.advanceTimersByTime(60_000);
  expect(sockets).toHaveLength(1);
  visible(true);
  expect(first.readyState).toBe(3);
  expect(sockets).toHaveLength(2);
  expect(fetch).not.toHaveBeenCalled();
});

it("keeps a short switch cheap when the built-in pong arrives", () => {
  const { first } = open(lobby);
  visible(false);
  visible(true);
  first.onmessage?.({ data: "pong" });
  vi.advanceTimersByTime(45_000);
  expect(sockets).toHaveLength(1);
  expect(first.sent).toEqual([identify, "ping"]);
});

it("backs off a dropped socket and ends expired rooms after the first failed upgrade", async () => {
  const { first, expired } = open(lobby);
  await first.drop();
  vi.advanceTimersByTime(180);
  expect(sockets).toHaveLength(2);
  expect(fetch).not.toHaveBeenCalled();
  vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 404 }));
  await sockets[1]!.drop();
  expect(expired).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(60_000);
  expect(sockets).toHaveLength(2);
});

it.each([
  { ...question, choice: 2 },
  { ...question, choice: 0 },
  { ...question, phase: "reveal" as const },
  { ...question, index: 1 },
  { ...question, game: 2 },
])("never forwards a pending answer across a receipt, reveal, question or game ($phase/$index/$game/$choice)", view => {
  const { room, onPending } = open(question);
  room.send(answer);
  vi.advanceTimersByTime(2500); // silent connection with no acknowledgement
  const second = sockets[1]!;
  second.open();
  second.frame(view);
  expect(second.sent).toEqual([identify]);
  expect(onPending).toHaveBeenLastCalledWith(undefined);
});

it("checks a saved vote on page restore and discards a late close from the old connection", async () => {
  const vote = { categories: ["Musik"], count: 10 };
  const voting = { categories: ["Musik"], counts: [10], maxCount: 20, leaders: [], voters: 0, mine: null };
  const { first, room, removed, onPending } = open({ ...lobby, voting });
  room.send({ type: "vote", game: 1, ...vote });
  window.dispatchEvent(new Event("pagehide"));
  window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
  const second = sockets[1]!;
  second.open();
  second.frame({ ...lobby, voting: { ...voting, mine: vote } });
  await first.drop(4003);
  expect(removed).not.toHaveBeenCalled();
  expect(second.sent).toEqual([identify]);
  expect(onPending).toHaveBeenLastCalledWith(undefined);
  await second.drop(4003);
  expect(removed).toHaveBeenCalledWith(true);
  window.dispatchEvent(new Event("online"));
  vi.advanceTimersByTime(30_000);
  expect(sockets).toHaveLength(2);
});
