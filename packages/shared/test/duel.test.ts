import { describe, expect, it } from "vitest";
import { ANSWER_GRACE_MS, ANSWER_TIME_MS, DUEL_ROUNDS, TURN_TIME_MS } from "../src/config";
import { answerQuestion, joinDuel, newDuel, pickCategory, revealQuestion, settle, turnOf, viewFor, winnerOf } from "../src/duel";
import { GameError } from "../src/errors";
import { makeBank, playTurn } from "./helpers";

const bank = makeBank();
const anna = { id: "u-anna", name: "Anna" };
const bo = { id: "u-bo", name: "Bo" };
const start = () => {
  const state = newDuel("d1", "ABCDE", anna, 1_000);
  joinDuel(state, bo, 2_000);
  return state;
};
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    return error instanceof GameError ? error.code : String(error);
  }
  return "ok";
};

describe("turn order", () => {
  it("keeps an invitation idle until a different player accepts, then grants the full turn", () => {
    const state = newDuel("d1", "ABCDE", anna, 0);
    joinDuel(state, anna, 50);
    expect(turnOf(state)).toBeNull();
    expect(viewFor(state, 0, bank)).toMatchObject({
      status: "open", action: "wait", round: 0, rounds: [], categoryChoices: [], deadline: null, winner: null,
    });
    expect(code(() => pickCategory(state, 0, "Cat 0", bank, new Set(), 100))).toBe("not_your_turn");
    expect(code(() => revealQuestion(state, 0, bank, 100))).toBe("not_your_turn");
    expect(code(() => answerQuestion(state, 0, { round: 0, index: 0, choice: 1 }, bank, 100))).toBe("not_your_turn");
    joinDuel(state, bo, TURN_TIME_MS - 1);
    expect(turnOf(state)).toEqual({ seat: 0, action: "pick", round: 0 });
    expect(state.deadline).toBe(2 * TURN_TIME_MS - 1);
    joinDuel(state, bo, TURN_TIME_MS + 1);
    expect(state.deadline).toBe(2 * TURN_TIME_MS - 1);
  });

  it("pauses a legacy solo round and rejects even retries until acceptance", () => {
    const state = start();
    playTurn(state, 0, bank, 3000);
    state.players.pop();
    expect(viewFor(state, 0, bank)).toMatchObject({ status: "open", action: "wait", deadline: null });
    expect(code(() => answerQuestion(state, 0, { round: 0, index: 0, choice: 1 }, bank, 7000))).toBe("not_your_turn");
    joinDuel(state, bo, 8000);
    expect(turnOf(state)).toEqual({ seat: 1, action: "play", round: 0 });
  });

  it("takes seven turns: the second to play a round picks the next", () => {
    const state = start();
    const seats: number[] = [];
    let now = 10_000;
    for (let turn = turnOf(state); turn; turn = turnOf(state)) {
      seats.push(turn.seat);
      now = playTurn(state, turn.seat, bank, now);
    }
    expect(seats).toEqual([0, 1, 0, 1, 0, 1, 0]);
    expect(state.rounds).toHaveLength(DUEL_ROUNDS);
    expect(state.rounds.map((r) => r.pickedBy)).toEqual([0, 1, 0, 1, 0, 1]);
  });

  it("rejects actions out of turn", () => {
    const state = start();
    expect(code(() => pickCategory(state, 1, "Cat 0", bank, new Set(), 0))).toBe("not_your_turn");
    expect(code(() => revealQuestion(state, 0, bank, 0))).toBe("not_your_turn");
    expect(code(() => pickCategory(state, 0, "Nope", bank, new Set(), 0))).toBe("invalid_category");
  });

  it("refuses a third player and ignores a repeated join", () => {
    const state = start();
    joinDuel(state, bo, 3_000);
    expect(state.players).toHaveLength(2);
    expect(code(() => joinDuel(state, { id: "u-cy", name: "Cy" }, 3_000))).toBe("duel_full");
  });
});

describe("categories and questions", () => {
  it("starts the timer 420 ms after a category pick even if a retry arrives after the intro", () => {
    const state = start();
    pickCategory(state, 0, viewFor(state, 0, bank).categoryChoices[0]!, bank, new Set(), 3000);
    expect(revealQuestion(state, 0, bank, 3000, "pick")).toMatchObject({ startsAt: 3420, serverNow: 3000 });
    expect(revealQuestion(state, 0, bank, 4000)).toMatchObject({ startsAt: 3420, serverNow: 4000 });
  });

  it("never offers the previous category and never repeats a question", () => {
    const state = start();
    let now = 0;
    for (let turn = turnOf(state); turn; turn = turnOf(state)) {
      if (turn.action === "pick" && turn.round > 0) {
        expect(viewFor(state, turn.seat, bank).categoryChoices).not.toContain(state.rounds[turn.round - 1]!.category);
      }
      now = playTurn(state, turn.seat, bank, now);
    }
    const ids = state.rounds.flatMap((r) => r.questionIds);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("gives both players the same questions in different option orders", () => {
    const state = start();
    pickCategory(state, 0, viewFor(state, 0, bank).categoryChoices[0]!, bank, new Set(), 0);
    const orders = new Set<string>();
    for (const duelId of ["d1", "d2", "d3", "d4"]) {
      const s = { ...structuredClone(state), id: duelId };
      const a = revealQuestion(s, 0, bank, 0);
      answerQuestion(s, 0, { round: 0, index: 0, choice: 0 }, bank, a.startsAt);
      answerQuestion(s, 0, { round: 0, index: 1, choice: (revealQuestion(s, 0, bank, 0), 0) }, bank, a.startsAt);
      answerQuestion(s, 0, { round: 0, index: 2, choice: (revealQuestion(s, 0, bank, 0), 0) }, bank, a.startsAt);
      const b = revealQuestion(s, 1, bank, 0);
      expect(b.question).toBe(a.question);
      expect([...b.options].sort()).toEqual([...a.options].sort());
      orders.add(a.options.join() + "|" + b.options.join());
    }
    expect(orders.size).toBeGreaterThan(1);
  });
});

describe("anti-cheat", () => {
  it("never restarts the clock when a question is revealed again", () => {
    const state = start();
    pickCategory(state, 0, viewFor(state, 0, bank).categoryChoices[0]!, bank, new Set(), 0);
    const first = revealQuestion(state, 0, bank, 100);
    const again = revealQuestion(state, 0, bank, 9_000);
    expect(again.startsAt).toBe(first.startsAt);
    expect(again.options).toEqual(first.options);
    expect(again.serverNow).toBe(9_000);
  });

  it("measures time on the server and counts a late answer as wrong", () => {
    const state = start();
    pickCategory(state, 0, viewFor(state, 0, bank).categoryChoices[0]!, bank, new Set(), 0);
    const q = revealQuestion(state, 0, bank, 0);
    const right = q.options.indexOf("right");
    const late = answerQuestion(state, 0, { round: 0, index: 0, choice: right }, bank, q.startsAt + ANSWER_TIME_MS + ANSWER_GRACE_MS + 1);
    expect(late).toMatchObject({ correct: false, timedOut: true, correctChoice: right, elapsedMs: ANSWER_TIME_MS });

    const q2 = revealQuestion(state, 0, bank, 50_000);
    const onTime = answerQuestion(state, 0, { round: 0, index: 1, choice: q2.options.indexOf("right") }, bank, q2.startsAt + 4_200);
    expect(onTime).toMatchObject({ correct: true, timedOut: false, elapsedMs: 4_200 });
  });

  it("returns the stored result when an answer is retried with another choice", () => {
    const state = start();
    pickCategory(state, 0, viewFor(state, 0, bank).categoryChoices[0]!, bank, new Set(), 0);
    const q = revealQuestion(state, 0, bank, 0);
    const wrong = (q.options.indexOf("right") + 1) % 4;
    answerQuestion(state, 0, { round: 0, index: 0, choice: wrong }, bank, q.startsAt + 1_000);
    const retry = answerQuestion(state, 0, { round: 0, index: 0, choice: q.options.indexOf("right") }, bank, q.startsAt + 2_000);
    expect(retry.correct).toBe(false);
    expect(retry.elapsedMs).toBe(1_000);
  });

  it("times out an opened question that was abandoned", () => {
    const state = start();
    pickCategory(state, 0, viewFor(state, 0, bank).categoryChoices[0]!, bank, new Set(), 0);
    revealQuestion(state, 0, bank, 0);
    expect(settle(state, bank, 60_000)).toBe(true);
    expect(viewFor(state, 0, bank).rounds[0]!.questions[0]!.you).toBe("wrong");
    expect(revealQuestion(state, 0, bank, 60_000).index).toBe(1);
  });

  it("hides the opponent's marks and topics until the viewer has played the round", () => {
    const state = start();
    let now = playTurn(state, 0, bank, 0);
    const before = viewFor(state, 1, bank);
    expect(before.rounds[0]!.questions.every((q) => q.them === null && q.topic === null)).toBe(true);
    expect(before.scores).toEqual([0, 0]);
    expect(JSON.stringify(before)).not.toContain("Question");

    const q = revealQuestion(state, 1, bank, now);
    const result = answerQuestion(state, 1, { round: 0, index: 0, choice: 0 }, bank, q.startsAt + 1);
    expect(result.opponent).toEqual({ choice: q.options.indexOf("right"), correct: true });
    now = playTurn(state, 1, bank, now);
    expect(viewFor(state, 1, bank).rounds[0]!.questions.every((x) => x.them === "right")).toBe(true);
  });
});

describe("ending", () => {
  const playAll = (rightFor: [(i: number) => boolean, (i: number) => boolean]) => {
    const state = start();
    let now = 0;
    for (let turn = turnOf(state); turn; turn = turnOf(state)) now = playTurn(state, turn.seat, bank, now, rightFor[turn.seat]);
    return state;
  };

  it("gives the win to the higher score", () => {
    const state = playAll([() => true, (i) => i > 0]);
    const view = viewFor(state, 1, bank);
    expect(view).toMatchObject({ status: "finished", action: "done", winner: 0, scores: [18, 12], deadline: null });
  });

  it("breaks a tie on total time", () => {
    const state = playAll([() => true, () => true]);
    expect(winnerOf(state)).toBe("draw");
    state.rounds[0]!.slots[1][0]!.elapsedMs! -= 1;
    expect(winnerOf(state)).toBe(1);
  });

  it("forfeits the turn when the deadline passes", () => {
    const state = start();
    const now = playTurn(state, 0, bank, 0);
    expect(state.deadline).toBe(now + TURN_TIME_MS);
    expect(settle(state, bank, now + TURN_TIME_MS)).toBe(false);
    expect(settle(state, bank, now + TURN_TIME_MS + 1)).toBe(true);
    expect(viewFor(state, 0, bank)).toMatchObject({ status: "finished", winner: 0, forfeited: true });
  });

  it("has no winner when nobody joined in time", () => {
    const state = newDuel("d1", "ABCDE", anna, 0);
    expect(code(() => joinDuel(state, bo, TURN_TIME_MS + 1))).toBe("duel_finished");
    expect(settle(state, bank, TURN_TIME_MS + 1)).toBe(true);
    expect(viewFor(state, 0, bank)).toMatchObject({ status: "finished", winner: null, forfeited: true });
  });
});
