/**
 * The duel rules operate on JSON-serialisable state. The functions update it
 * in place and the Worker's DuelDO persists it between turns.
 */
import { canonicalCategory } from "./categories";
import { DUEL_ROUNDS, QUESTIONS_PER_ROUND, TURN_TIME_MS } from "./config";
import type { AnswerRequest, AnswerResult, DuelView, QuestionView, Seat, User } from "./contract";
import { GameError } from "./errors";
import { ALL_LANGUAGES, SOURCE_LANGUAGE, type Language } from "./language";
import { mustGet, type Bank } from "./questions";
import { createRng } from "./rng";
import { categoryChoices, selectRound } from "./select";
import { closeSlot, isAnswered, isOverdue, isPending, markOf, openSlot, toAnswerResult, toQuestionView, type QuestionEntry, type Slot } from "./slots";

export interface RoundState {
  category: string;
  pickedBy: Seat;
  questionIds: string[];
  /** slots[seat][question index] */
  slots: [(Slot | null)[], (Slot | null)[]];
}

export interface DuelState {
  id: string;
  code: string;
  players: User[];
  rounds: RoundState[];
  createdAt: number;
  updatedAt: number;
  /** While open this expires the invitation. After acceptance it belongs to the current turn. */
  deadline: number | null;
  forfeitBy: Seat | null;
  rematchId: string | null;
  /** Question language per seat. Missing in duels from before there was a choice, and until a seat is taken. */
  languages?: (Language | null)[];
}

export interface Turn {
  seat: Seat;
  action: "pick" | "play";
  round: number;
}

const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);
/** Seat 0 picks the odd rounds (1, 3, 5), seat 1 the even ones. */
const pickerOf = (round: number): Seat => (round % 2 === 0 ? 0 : 1);
const roundDone = (round: RoundState, seat: Seat) => round.slots[seat].every(isAnswered);

export function newDuel(id: string, code: string, host: User, now: number): DuelState {
  return {
    id,
    code,
    players: [host],
    rounds: [],
    createdAt: now,
    updatedAt: now,
    deadline: now + TURN_TIME_MS,
    forfeitBy: null,
    rematchId: null,
  };
}

/** The picker plays a round first, then the other player; the last one to play picks the next round. */
export function turnOf(state: DuelState): Turn | null {
  if (state.forfeitBy !== null || state.players.length < 2) return null;
  for (let r = 0; r < DUEL_ROUNDS; r++) {
    const round = state.rounds[r];
    const picker = pickerOf(r);
    if (!round) return { seat: picker, action: "pick", round: r };
    if (!roundDone(round, picker)) return { seat: picker, action: "play", round: r };
    if (!roundDone(round, other(picker))) return { seat: other(picker), action: "play", round: r };
  }
  return null;
}

export const isFinished = (state: DuelState) =>
  state.forfeitBy !== null || (state.players.length === 2 && turnOf(state) === null);
export const seatOf = (state: DuelState, userId: string): Seat | null => {
  const index = state.players.findIndex((p) => p.id === userId);
  return index === 0 || index === 1 ? index : null;
};

export const languageOf = (state: DuelState, seat: Seat): Language => state.languages?.[seat] ?? SOURCE_LANGUAGE;

/** Remembers which language a player reads. Returns true when it changed. */
export function setLanguage(state: DuelState, seat: Seat, language: Language): boolean {
  if (languageOf(state, seat) === language && state.languages?.[seat]) return false;
  const languages = [state.languages?.[0] ?? null, state.languages?.[1] ?? null];
  languages[seat] = language;
  state.languages = languages;
  return true;
}

/** The languages a new round must exist in: both players' own, or every language while the opponent is unknown. */
export const roundLanguages = (state: DuelState): readonly Language[] =>
  state.players.length < 2 ? ALL_LANGUAGES : [...new Set([languageOf(state, 0), languageOf(state, 1)])];

export function usedQuestionIds(state: DuelState): Set<string> {
  return new Set(state.rounds.flatMap((r) => r.questionIds));
}

function touch(state: DuelState, before: Turn | null, now: number): void {
  const after = turnOf(state);
  state.updatedAt = now;
  if (!after) state.deadline = null;
  else if (after.seat !== before?.seat) state.deadline = now + TURN_TIME_MS;
}

function requireTurn(state: DuelState, seat: Seat, action: Turn["action"]): Turn {
  const turn = turnOf(state);
  if (!turn) throw new GameError(isFinished(state) ? "duel_finished" : "not_your_turn");
  if (turn.seat !== seat || turn.action !== action) throw new GameError("not_your_turn");
  return turn;
}

export function joinDuel(state: DuelState, user: User, now: number): void {
  if (seatOf(state, user.id) !== null) return;
  if (state.players.length >= 2) throw new GameError("duel_full");
  if (isFinished(state) || (state.deadline !== null && now > state.deadline)) throw new GameError("duel_finished");
  state.players.push(user);
  state.updatedAt = now;
  state.deadline = now + TURN_TIME_MS;
}

export function offeredCategories(state: DuelState, bank: Bank, round: number): string[] {
  const previous = state.rounds[round - 1]?.category ?? null;
  return categoryChoices(bank, usedQuestionIds(state), previous && canonicalCategory(previous), createRng(`${state.id}:categories:${round}`));
}

/** Starts a round from `bank`, which must hold questions both players can read. `seen` is every question id either player has had before; `blocked` are quarantined ids. */
export function pickCategory(
  state: DuelState,
  seat: Seat,
  category: string,
  bank: Bank,
  seen: ReadonlySet<string>,
  now: number,
  blocked: ReadonlySet<string> = new Set(),
): string[] {
  const turn = requireTurn(state, seat, "pick");
  if (!offeredCategories(state, bank, turn.round).includes(category)) throw new GameError("invalid_category");
  const questionIds = selectRound(bank, category, { used: usedQuestionIds(state), seen, blocked }, createRng(`${state.id}:round:${turn.round}`));
  const empty = () => Array<Slot | null>(QUESTIONS_PER_ROUND).fill(null);
  state.rounds.push({ category, pickedBy: seat, questionIds, slots: [empty(), empty()] });
  touch(state, turn, now);
  return questionIds;
}

/**
 * Applies everything that happens by the clock alone: an opened question that
 * ran out counts as wrong, and an expired turn forfeits the duel.
 * Returns true when the state changed.
 */
export function settle(state: DuelState, bank: Bank, now: number): boolean {
  if (state.players.length < 2) {
    if (state.deadline === null || now <= state.deadline) return false;
    state.forfeitBy = 0;
    state.deadline = null;
    state.updatedAt = now;
    return true;
  }
  const before = turnOf(state);
  if (!before) return false;
  let changed = false;
  for (const round of state.rounds) {
    round.slots.forEach((slots) =>
      slots.forEach((slot, i) => {
        if (!isPending(slot) || !isOverdue(slot, now)) return;
        closeSlot(slot, mustGet(bank, round.questionIds[i]!), null, now);
        changed = true;
      }),
    );
  }
  if (changed) touch(state, before, now);
  const turn = turnOf(state);
  if (turn && state.deadline !== null && now > state.deadline) {
    state.forfeitBy = turn.seat;
    state.deadline = null;
    state.updatedAt = now;
    changed = true;
  }
  return changed;
}

/** Opens the player's next question. Asking again returns the same slot: the clock never restarts. */
export function revealQuestion(state: DuelState, seat: Seat, bank: Bank, now: number, entry?: QuestionEntry): QuestionView {
  settle(state, bank, now);
  const turn = requireTurn(state, seat, "play");
  const round = state.rounds[turn.round]!;
  const slots = round.slots[seat];
  const index = slots.findIndex((slot) => !isAnswered(slot));
  const question = mustGet(bank, round.questionIds[index]!);
  const slot = (slots[index] ??= openSlot(`${state.id}:${seat}:${question.id}`, now, entry));
  state.updatedAt = now;
  return toQuestionView(slot, question, { round: turn.round, index, total: QUESTIONS_PER_ROUND }, now);
}

export function answerQuestion(state: DuelState, seat: Seat, request: AnswerRequest, bank: Bank, now: number): AnswerResult {
  // Even a retry of an old, previously opened question needs both seats.
  if (state.players.length < 2) throw new GameError("not_your_turn");
  const round = state.rounds[request.round];
  const slot = round?.slots[seat][request.index];
  if (!round || !slot) throw new GameError("no_open_question");
  const question = mustGet(bank, round.questionIds[request.index]!);
  if (!isAnswered(slot)) {
    const turn = requireTurn(state, seat, "play");
    if (turn.round !== request.round) throw new GameError("wrong_question");
    closeSlot(slot, question, request.choice, now);
    touch(state, turn, now);
  }
  // Answering twice (a retry after a dropped response) returns the stored result.
  const result = toAnswerResult(slot, question, roundDone(round, seat));
  const theirs = round.slots[other(seat)][request.index];
  if (isAnswered(theirs)) {
    const shown = theirs.choice == null ? null : slot.order.indexOf(theirs.choice);
    result.opponent = { choice: shown, correct: theirs.correct === true };
  }
  return result;
}

const correctCount = (state: DuelState, seat: Seat, rounds = state.rounds) =>
  rounds.reduce((sum, round) => sum + round.slots[seat].filter((slot) => slot?.correct).length, 0);
const totalTime = (state: DuelState, seat: Seat) =>
  state.rounds.reduce((sum, round) => sum + round.slots[seat].reduce((ms, slot) => ms + (slot?.elapsedMs ?? 0), 0), 0);

/** Most right answers wins; a tie goes to the faster player. A forfeit loses, unless nobody ever joined. */
export function winnerOf(state: DuelState): Seat | "draw" | null {
  if (!isFinished(state)) return null;
  if (state.forfeitBy !== null) return state.players.length < 2 ? null : other(state.forfeitBy);
  const [a, b] = [correctCount(state, 0), correctCount(state, 1)];
  if (a !== b) return a > b ? 0 : 1;
  const [ta, tb] = [totalTime(state, 0), totalTime(state, 1)];
  return ta === tb ? "draw" : ta < tb ? 0 : 1;
}

/** Projects the state for one player, hiding whatever they must not know yet. */
export function viewFor(state: DuelState, seat: Seat, bank: Bank, draw: Bank = bank): DuelView {
  const turn = turnOf(state);
  const finished = isFinished(state);
  const them = other(seat);
  const visible = state.rounds.filter((round) => finished || roundDone(round, seat));
  const scores: [number, number] = [0, 0];
  scores[seat] = correctCount(state, seat);
  scores[them] = correctCount(state, them, visible);
  const action = finished ? "done" : turn?.seat === seat ? turn.action : "wait";
  return {
    id: state.id,
    code: state.code,
    status: finished ? "finished" : state.players.length < 2 ? "open" : "active",
    players: state.players,
    you: seat,
    action,
    round: turn?.round ?? (finished ? DUEL_ROUNDS - 1 : 0),
    totalRounds: DUEL_ROUNDS,
    rounds: state.rounds.map((round) => ({
      category: round.category,
      pickedBy: round.pickedBy,
      questions: round.questionIds.map((id, i) => ({
        topic: finished || round.slots[seat][i] ? mustGet(bank, id).topic : null,
        you: markOf(round.slots[seat][i]),
        them: visible.includes(round) ? markOf(round.slots[them][i]) : null,
      })),
    })),
    scores,
    winner: winnerOf(state),
    forfeited: state.forfeitBy !== null,
    categoryChoices: action === "pick" ? offeredCategories(state, draw, turn!.round) : [],
    deadline: turn ? state.deadline : null,
    rematchId: state.rematchId,
    updatedAt: state.updatedAt,
  };
}
