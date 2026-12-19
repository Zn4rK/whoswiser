import {
  aggregate,
  answeredCount,
  applyAnswer,
  buildProfile,
  isPending,
  MIN_ANSWERS_TO_RANK,
  mustGet,
  newSkillRow,
  recordAnswer,
  toStatsView,
  answerPoolQuestion,
  answerQuestion,
  buildPoolResult,
  CODE_ALPHABET,
  CODE_LENGTH,
  createRng,
  entryOf,
  GameError,
  isRunFinished,
  joinDuel,
  newDuel,
  newPoolRun,
  pickCategory,
  planNextSet,
  poolCatalog,
  poolOverview,
  randomCode,
  revealPoolQuestion,
  revealQuestion,
  seatOf,
  settle,
  turnOf,
  viewFor,
  type AnswerRequest,
  type AnswerResult,
  type Bank,
  type DuelState,
  type DuelView,
  type PoolRun,
  type PoolCatalog,
  type PoolSet,
  type ReportRequest,
  type ScopeTally,
  type Seat,
  type SkillRow,
  type Slot,
  type User,
} from "@klokduell/shared";
import { playSimTurn, simName, simulatePercentile, simulatePoolField, simulateQuestionStats } from "./sim";
import type { KeyValue } from "./storage";
import type { Backend } from "./types";

const STORE_KEY = "klokduell:local:v1";

interface Store {
  user: User | null;
  duels: Record<string, DuelState>;
  seen: string[];
  runs: Record<string, PoolRun>;
  skills: Record<string, SkillRow>;
  scopes: ScopeTally;
  answered: string[];
  reported: string[];
}

const emptyStore = (): Store => ({
  user: null,
  duels: {},
  seen: [],
  runs: {},
  skills: {},
  scopes: { local: { answered: 0, correct: 0 }, global: { answered: 0, correct: 0 } },
  answered: [],
  reported: [],
});

export interface LocalOptions {
  /** How long the simulated friend waits before joining or playing. */
  simDelayMs?: [join: number, play: number];
  now?: () => number;
}

const newId = () => globalThis.crypto?.randomUUID?.() ?? `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/**
 * The whole game in the browser: the shared rules, state in localStorage and a
 * simulated friend and pool field instead of real players. Used by the offline
 * demo and handy for UI work without a Worker running.
 */
export class LocalBackend implements Backend {
  readonly simulated = true;
  private store: Store;
  private catalog: PoolCatalog;
  private listeners = new Set<{ duelId: string | null; onChange: () => void }>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private delays: [number, number];
  private now: () => number;

  constructor(
    private bank: Bank,
    private storage: KeyValue,
    options: LocalOptions = {},
  ) {
    this.delays = options.simDelayMs ?? [3_000, 4_500];
    this.now = options.now ?? Date.now;
    this.catalog = poolCatalog(bank);
    this.store = this.load();
    for (const duel of Object.values(this.store.duels)) this.scheduleSim(duel);
  }

  private load(): Store {
    try {
      const raw = this.storage.get(STORE_KEY);
      if (raw) return { ...emptyStore(), ...(JSON.parse(raw) as Partial<Store>) };
    } catch {
      // Corrupt or unreadable: start fresh.
    }
    return emptyStore();
  }

  private save(changedDuel?: string): void {
    this.storage.set(STORE_KEY, JSON.stringify(this.store));
    if (changedDuel === undefined) return;
    for (const listener of this.listeners) if (listener.duelId === null || listener.duelId === changedDuel) listener.onChange();
  }

  private me(): User {
    if (!this.store.user) throw new GameError("unauthorized");
    return this.store.user;
  }

  private duel(id: string): { state: DuelState; seat: Seat } {
    const state = this.store.duels[id];
    const seat = state && seatOf(state, this.me().id);
    if (!state || seat == null) throw new GameError("not_found", "Unknown duel");
    return { state, seat };
  }

  private remember(ids: string[]): void {
    this.store.seen = [...new Set([...this.store.seen, ...ids])];
  }

  /**
   * Books a fresh answer like the Worker does: the player's skill moves against
   * the question's difficulty. The "everyone else" numbers are generated.
   */
  private book(result: AnswerResult, slot: Slot, fresh: boolean): void {
    const question = mustGet(this.bank, result.questionId);
    const stats = simulateQuestionStats(question);
    if (fresh) {
      const row = (this.store.skills[question.category] ??= newSkillRow(question.category));
      const tally = question.scope === "se" || question.scope === "nordic" ? this.store.scopes.local : this.store.scopes.global;
      applyAnswer(row, result.correct, result.elapsedMs, stats.b);
      tally.answered++;
      if (result.correct) tally.correct++;
      this.store.answered = [...new Set([...this.store.answered, question.id])];
    }
    recordAnswer(stats, { choice: slot.choice ?? null, correct: result.correct, ms: result.elapsedMs, theta: 0 });
    result.stats = toStatsView(stats, true);
  }

  /** The simulated friend joins an open duel once it is their turn, then plays each turn after a pause. */
  private scheduleSim(state: DuelState): void {
    const mine = seatOf(state, this.store.user?.id ?? "");
    const turn = turnOf(state);
    if (mine === null || !turn || turn.seat === mine || this.timers.has(state.id)) return;
    const joining = state.players.length < 2;
    const timer = setTimeout(() => {
      this.timers.delete(state.id);
      const now = this.now();
      if (joining) joinDuel(state, { id: `sim-${state.id}`, name: simName(state.id) }, now);
      else playSimTurn(state, turn.seat, this.bank, new Set(this.store.seen), now, createRng(`${state.id}:${state.updatedAt}`));
      this.save(state.id);
      this.scheduleSim(state);
    }, this.delays[joining ? 0 : 1]);
    this.timers.set(state.id, timer);
  }

  private view(state: DuelState, seat: Seat): DuelView {
    if (settle(state, this.bank, this.now())) this.save();
    return viewFor(state, seat, this.bank);
  }

  async currentUser() {
    return this.store.user;
  }

  async signUp(name: string) {
    this.store.user = { id: newId(), name: name.trim() };
    this.save();
    return this.store.user;
  }

  async listDuels() {
    const me = this.me();
    return Object.values(this.store.duels)
      .map((state) => this.view(state, seatOf(state, me.id) ?? 0))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async createDuel() {
    const id = newId();
    const state = newDuel(id, randomCode(CODE_ALPHABET, CODE_LENGTH), this.me(), this.now());
    this.store.duels[id] = state;
    this.save(id);
    return this.view(state, 0);
  }

  async getDuel(id: string) {
    const { state, seat } = this.duel(id);
    return this.view(state, seat);
  }

  /** In the demo every well-formed code "belongs" to a simulated friend who has already played round 1. */
  async peekInvite(code: string) {
    const normal = code.trim().toUpperCase();
    if (!new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`).test(normal)) throw new GameError("not_found", "Unknown invite code");
    const existing = Object.values(this.store.duels).find((d) => d.code === normal);
    return {
      code: normal,
      duelId: existing?.id ?? `invite-${normal}`,
      hostName: existing?.players[0]?.name ?? simName(`invite-${normal}`),
      joinable: !existing,
      yours: !!existing,
    };
  }

  async joinDuel(code: string) {
    const invite = await this.peekInvite(code);
    const me = this.me();
    const existing = this.store.duels[invite.duelId];
    if (existing) return this.view(existing, seatOf(existing, me.id) ?? 0);
    const now = this.now();
    const state = newDuel(invite.duelId, invite.code, { id: `sim-${invite.duelId}`, name: invite.hostName }, now);
    playSimTurn(state, 0, this.bank, new Set(this.store.seen), now, createRng(invite.duelId));
    joinDuel(state, me, now);
    this.store.duels[state.id] = state;
    this.save(state.id);
    return this.view(state, 1);
  }

  async pickCategory(duelId: string, category: string) {
    const { state, seat } = this.duel(duelId);
    pickCategory(state, seat, category, this.bank, new Set(this.store.seen), this.now());
    this.save(duelId);
    return this.view(state, seat);
  }

  async revealQuestion(duelId: string) {
    const { state, seat } = this.duel(duelId);
    try {
      return revealQuestion(state, seat, this.bank, this.now());
    } finally {
      this.save();
    }
  }

  async answerQuestion(duelId: string, answer: AnswerRequest) {
    const { state, seat } = this.duel(duelId);
    const slotOf = () => state.rounds[answer.round]?.slots[seat][answer.index];
    const fresh = isPending(slotOf());
    const result = answerQuestion(state, seat, answer, this.bank, this.now());
    this.book(result, slotOf()!, fresh);
    if (result.done) this.remember(state.rounds[answer.round]?.questionIds ?? []);
    this.save(duelId);
    this.scheduleSim(state);
    return result;
  }

  async rematch(duelId: string) {
    const { state, seat } = this.duel(duelId);
    const opponent = state.players[seat === 0 ? 1 : 0];
    if (!opponent) throw new GameError("bad_request", "No opponent to rematch");
    if (!state.rematchId) {
      const id = newId();
      const next = newDuel(id, randomCode(CODE_ALPHABET, CODE_LENGTH), this.me(), this.now());
      joinDuel(next, { ...opponent, id: `sim-${id}` }, this.now());
      this.store.duels[id] = next;
      state.rematchId = id;
      this.save(id);
    }
    return this.view(this.store.duels[state.rematchId]!, 0);
  }

  watch(duelId: string | null, onChange: () => void) {
    const listener = { duelId, onChange };
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  private finishedSets(): Set<string> {
    return new Set(Object.values(this.store.runs).filter(isRunFinished).map((run) => run.setId));
  }

  private set(setId: string): PoolSet {
    const set = this.catalog.byId.get(setId);
    if (!set) throw new GameError("not_found", "Unknown set");
    return set;
  }

  async poolOverview() {
    return poolOverview(this.catalog, this.finishedSets());
  }

  /** Reports stay on this device in the demo, so nothing is ever quarantined here. */
  async poolNext(category?: string) {
    const runs = this.store.runs;
    const started = new Set(Object.keys(runs));
    const progress = { played: this.finishedSets(), started, seen: new Set(this.store.seen) };
    return planNextSet(this.catalog, category ?? null, progress, (set) => (runs[set.id] ? answeredCount(runs[set.id]!) : 0));
  }

  async poolReveal(setId: string) {
    const set = this.set(setId);
    const run = (this.store.runs[setId] ??= newPoolRun(set, this.me().id));
    try {
      return revealPoolQuestion(run, set, this.bank, this.now());
    } finally {
      this.save();
    }
  }

  async poolAnswer(setId: string, answer: AnswerRequest) {
    const set = this.set(setId);
    const run = this.store.runs[setId];
    if (!run) throw new GameError("no_open_question");
    const fresh = isPending(run.slots[answer.index]);
    const result = answerPoolQuestion(run, set, answer, this.bank, this.now());
    this.book(result, run.slots[answer.index]!, fresh);
    if (result.done) this.remember(set.questionIds);
    this.save();
    return result;
  }

  async poolResult(setId: string) {
    const set = this.set(setId);
    const run = this.store.runs[setId];
    if (!run || !isRunFinished(run)) throw new GameError("set_not_finished");
    const mine = entryOf(run);
    const field = [...simulatePoolField(set, this.bank), mine];
    return buildPoolResult(set, mine, aggregate(field, mine), this.bank, true);
  }

  async reportQuestion(report: ReportRequest) {
    this.me();
    if (!this.store.answered.includes(report.questionId)) throw new GameError("not_answered");
    if (this.store.reported.includes(report.questionId)) return { accepted: false };
    this.store.reported.push(report.questionId);
    this.save();
    return { accepted: true };
  }

  async profile() {
    const rows = Object.values(this.store.skills);
    const percentiles = Object.fromEntries(rows.filter((row) => row.answers >= MIN_ANSWERS_TO_RANK).map((row) => [row.category, simulatePercentile(row.theta)]));
    return buildProfile(this.me().name, this.bank.categories, rows, this.store.scopes, percentiles, true);
  }
}
