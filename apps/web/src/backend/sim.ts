/**
 * Simulated players for the offline demo: a friend who takes their duel turns
 * and a generated field of pool results. Everything here is fake by design and
 * is only reachable from LocalBackend, which reports `simulated: true`.
 */
import {
  ANSWER_TIME_MS,
  answerQuestion,
  createRng,
  expectedCorrect,
  newQuestionStats,
  mustGet,
  offeredCategories,
  pick,
  pickCategory,
  revealQuestion,
  turnOf,
  type Bank,
  type DuelState,
  type PoolEntry,
  type PoolSet,
  type Question,
  type QuestionStats,
  type Rng,
  type Seat,
} from "@whoswiser/shared";

export const SIM_NAMES = ["Maja", "Elias", "Saga", "Nils", "Alva", "Hugo", "Tyra", "Love"];
export const simName = (seed: string) => pick(SIM_NAMES, createRng(`name:${seed}`));

/** Chance of a right answer by difficulty 1–3. */
const SKILL = [0, 0.72, 0.54, 0.36];

/** Plays everything the seat has to do right now (pick + answer), as if it happened just before `now`. */
export function playSimTurn(state: DuelState, seat: Seat, bank: Bank, seen: ReadonlySet<string>, now: number, rng: Rng): void {
  let clock = now - 4 * (ANSWER_TIME_MS + 5_000);
  for (let turn = turnOf(state); turn?.seat === seat; turn = turnOf(state)) {
    if (turn.action === "pick") {
      pickCategory(state, seat, pick(offeredCategories(state, bank, turn.round), rng), bank, seen, clock);
      continue;
    }
    const view = revealQuestion(state, seat, bank, clock);
    const question = mustGet(bank, state.rounds[view.round]!.questionIds[view.index]!);
    const answer = question.options[question.answer]!;
    const wrong = [0, 1, 2, 3].filter((i) => view.options[i] !== answer);
    const choice = rng() < SKILL[question.difficulty]! ? view.options.indexOf(answer) : pick(wrong, rng);
    clock = view.startsAt + 2_500 + Math.floor(rng() * 9_000);
    answerQuestion(state, seat, { round: view.round, index: view.index, choice }, bank, clock);
  }
  state.updatedAt = now;
}

/** A plausible, deterministic field of other players for one pool set. */
export function simulatePoolField(set: PoolSet, bank: Bank): PoolEntry[] {
  const rng = createRng(`field:${set.id}`);
  const players = 140 + Math.floor(rng() * 260);
  // Anchored to the same made-up statistics the reveal shows, so the two views of a question agree.
  const questions = set.questionIds.map((id) => {
    const stats = simulateQuestionStats(mustGet(bank, id));
    return { base: stats.correct / stats.attempts, quirk: 0 };
  });
  return Array.from({ length: players }, () => {
    const talent = (rng() + rng() + rng() - 1.5) * 0.32;
    const marks = questions.map((q) => rng() < Math.min(0.97, Math.max(0.05, q.base + q.quirk + talent)));
    const timeMs = marks.reduce((sum) => sum + 3_000 + Math.floor(rng() * 10_000), 0);
    return { marks, score: marks.filter(Boolean).length, timeMs };
  });
}

/** Made-up global statistics for one question: a few hundred answers around its written difficulty. */
export function simulateQuestionStats(question: Question): QuestionStats {
  const rng = createRng(`stats:${question.id}`);
  const stats = newQuestionStats(question);
  stats.b += (rng() - 0.5) * 1.2;
  stats.attempts = 60 + Math.floor(rng() * 840);
  stats.correct = Math.round(stats.attempts * Math.min(0.97, Math.max(0.04, expectedCorrect(0, stats.b) + (rng() - 0.5) * 0.1)));
  stats.totalMs = stats.attempts * (4_000 + Math.floor(rng() * 6_000));
  const weights = question.options.map(() => 0.2 + rng());
  const wrongWeight = weights.reduce((sum, w, i) => (i === question.answer ? sum : sum + w), 0);
  stats.optionCounts = weights.map((w, i) => (i === question.answer ? stats.correct : Math.round(((stats.attempts - stats.correct) * w) / wrongWeight)));
  return stats;
}

/** Where a skill would sit among players whose skills are spread like a bell curve around 0. */
export function simulatePercentile(theta: number): number {
  return Math.round(100 / (1 + Math.exp(-1.9 * theta)));
}
