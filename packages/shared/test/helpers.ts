import { answerQuestion, pickCategory, revealQuestion, turnOf, viewFor, type DuelState } from "../src/duel";
import { loadBank, type Bank, type LoadedBank, type Question } from "../src/questions";
import type { Seat } from "../src/contract";

/** 8 categories × 6 questions; option 0 is always correct. */
export function makeBank(categories = 8, perCategory = 6): LoadedBank {
  const rows: Question[] = [];
  for (let c = 0; c < categories; c++)
    for (let i = 0; i < perCategory; i++)
      rows.push({
        id: `c${c}q${i}`,
        topic: `Topic ${c}`,
        question: `Question ${c}/${i}?`,
        options: ["right", "wrong a", "wrong b", "wrong c"],
        answer: 0,
        category: `Cat ${c}`,
        explanation: "Because.",
        scope: "global",
        difficulty: ((i % 3) + 1) as 1 | 2 | 3,
      });
  return loadBank(rows);
}

export const ANSWER_AFTER_MS = 5_000;

/** Plays whatever the seat has to do until the turn passes. `right` decides each answer. Returns the new time. */
export function playTurn(state: DuelState, seat: Seat, bank: Bank, now: number, right: (index: number) => boolean = () => true): number {
  for (;;) {
    const turn = turnOf(state);
    if (!turn || turn.seat !== seat) return now;
    if (turn.action === "pick") {
      pickCategory(state, seat, viewFor(state, seat, bank).categoryChoices[0]!, bank, new Set(), now);
      continue;
    }
    const view = revealQuestion(state, seat, bank, now);
    now = view.startsAt + ANSWER_AFTER_MS;
    const correct = view.options.indexOf("right");
    answerQuestion(state, seat, { round: view.round, index: view.index, choice: right(view.index) ? correct : (correct + 1) % 4 }, bank, now);
  }
}
