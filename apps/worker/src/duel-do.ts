import { SqliteDurableObject } from "durable-db/db";
import {
  answerQuestion,
  GameError,
  isPending,
  joinDuel,
  mustGet,
  newDuel,
  pickCategory,
  revealQuestion,
  seatOf,
  settle,
  viewFor,
  type AnswerRequest,
  type DuelState,
  type DuelView,
  type InviteInfo,
  type QuestionView,
  type Seat,
  type ServerMessage,
  type User,
} from "@whoswiser/shared";
import { bankSv } from "@whoswiser/shared/bank";
import { directoryStub, duelStub, userStub, type Env } from "./env";
import { answerResponse, peekStats, recordAnswer } from "./record";
import { attempt, type Result } from "./result";

/**
 * One per duel and the only writer of its state, so turns can't race.
 * The rules live in @whoswiser/shared; this class adds persistence, the turn
 * alarm, the per-player index in UserDO and WebSocket fan-out.
 */
export class DuelDO extends SqliteDurableObject<Env> {
  migrations = {
    "0001_duel": { chunks: [[
      "CREATE TABLE IF NOT EXISTS duel (id INTEGER PRIMARY KEY CHECK (id = 1), state TEXT NOT NULL)",
    ]] },
  };
  private state: DuelState | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      await this.ensureMigrations();
      const row = this.sql.exec<{ state: string }>("SELECT state FROM duel WHERE id = 1").toArray()[0];
      if (row) this.state = JSON.parse(row.state) as DuelState;
    });
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"type":"ping"}', '{"type":"pong"}'));
  }

  async create(id: string, code: string, players: User[]): Promise<DuelView> {
    const now = Date.now();
    this.state = newDuel(id, code, players[0]!, now);
    if (players[1]) joinDuel(this.state, players[1], now);
    await this.commit();
    return viewFor(this.state, 0, bankSv);
  }

  invite(userId: string): Result<InviteInfo> {
    return attempt(() => {
      const state = this.loaded();
      const view = viewFor(state, 0, bankSv);
      return {
        code: state.code,
        duelId: state.id,
        hostName: state.players[0]!.name,
        joinable: view.status === "open",
        yours: seatOf(state, userId) !== null,
      };
    });
  }

  async join(user: User): Promise<Result<DuelView>> {
    return this.mutate((state) => {
      joinDuel(state, user, Date.now());
      return viewFor(state, this.seat(user.id), bankSv);
    });
  }

  async view(userId: string): Promise<Result<DuelView>> {
    const seat = attempt(() => this.seat(userId));
    if (!seat.ok) return seat;
    if (settle(this.loaded(), bankSv, Date.now())) await this.commit();
    return { ok: true, value: viewFor(this.loaded(), seat.value, bankSv) };
  }

  async pick(userId: string, category: string): Promise<Result<DuelView>> {
    const [seenLists, quarantined] = await Promise.all([
      Promise.all(this.loaded().players.map((p) => userStub(this.env, p.id).seen())),
      directoryStub(this.env).quarantined(),
    ]);
    let picked: string[] = [];
    const result = await this.mutate((state) => {
      picked = pickCategory(state, this.seat(userId), category, bankSv, new Set(seenLists.flat()), Date.now(), new Set(quarantined));
      return viewFor(state, this.seat(userId), bankSv);
    });
    if (result.ok) this.ctx.waitUntil(userStub(this.env, userId).addSeen(picked));
    return result;
  }

  async reveal(userId: string): Promise<Result<QuestionView>> {
    return this.mutate((state) => revealQuestion(state, this.seat(userId), bankSv, Date.now()), false);
  }

  async answer(userId: string, request: AnswerRequest, stream = false): Promise<Result<Response>> {
    const slotOf = () => {
      const seat = seatOf(this.loaded(), userId);
      return seat === null ? undefined : this.loaded().rounds[request.round]?.slots[seat][request.index];
    };
    const fresh = isPending(slotOf());
    const result = await this.mutate((state) => answerQuestion(state, this.seat(userId), request, bankSv, Date.now()));
    if (!result.ok) return result;
    const round = this.loaded().rounds[request.round]!;
    const question = mustGet(bankSv, result.value.questionId);
    // A retried answer returns the stored result and is not counted twice.
    const stats = fresh ? recordAnswer(this.env, userId, question, slotOf()!, "duel") : peekStats(this.env, question.id);
    if (result.value.done) this.ctx.waitUntil(userStub(this.env, userId).addSeen(round.questionIds));
    return { ok: true, value: await answerResponse(this.ctx, result.value, stats, stream) };
  }

  /** Both players asking for a rematch end up in the same new duel. */
  async rematch(userId: string): Promise<Result<DuelView>> {
    const seat = attempt(() => this.seat(userId));
    if (!seat.ok) return seat;
    const state = this.loaded();
    if (state.players.length < 2) return { ok: false, code: "bad_request", message: "No opponent to rematch" };
    // Keep a second request from allocating another code while the first awaits the new duel.
    const rematchId = state.rematchId ?? await this.ctx.blockConcurrencyWhile(async () => {
      const newId = crypto.randomUUID();
      const newCode = await directoryStub(this.env).claim(newId);
      const challenger = state.players[seat.value]!;
      const opponent = state.players[seat.value === 0 ? 1 : 0]!;
      await duelStub(this.env, newId).create(newId, newCode, [challenger, opponent]);
      state.rematchId = newId;
      state.updatedAt = Date.now();
      await this.commit();
      return newId;
    });
    return (await duelStub(this.env, rematchId).view(userId)) as Result<DuelView>;
  }

  /** WebSocket upgrade (already authenticated by the router). Hibernates between messages. */
  async fetch(request: Request): Promise<Response> {
    const userId = new URL(request.url).searchParams.get("user") ?? "";
    if (!this.state || seatOf(this.state, userId) === null) return new Response("Not a player", { status: 403 });
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], [userId]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  async webSocketMessage(): Promise<void> {
    // Pings are answered by the auto-response without waking the object.
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    ws.close(code === 1005 || code === 1006 ? 1000 : code);
  }

  /** Turn deadline: the player who didn't move forfeits. */
  async alarm(): Promise<void> {
    if (this.state && settle(this.state, bankSv, Date.now())) await this.commit();
    else await this.schedule();
  }

  private loaded(): DuelState {
    if (!this.state) throw new GameError("not_found", "Unknown duel");
    return this.state;
  }

  private seat(userId: string): Seat {
    const seat = seatOf(this.loaded(), userId);
    if (seat === null) throw new GameError("not_found", "Not a player in this duel");
    return seat;
  }

  private async mutate<T>(run: (state: DuelState) => T, notify = true): Promise<Result<T>> {
    const result = attempt(() => run(this.loaded()));
    if (this.state && (result.ok || settle(this.state, bankSv, Date.now()))) await this.commit(notify);
    return result;
  }

  private async commit(notify = true): Promise<void> {
    const state = this.loaded();
    this.sql.exec("INSERT OR REPLACE INTO duel (id, state) VALUES (1, ?)", JSON.stringify(state));
    await this.schedule();
    if (!notify) return;
    await Promise.all(state.players.map((p, i) => userStub(this.env, p.id).putDuel(viewFor(state, i as Seat, bankSv))));
    const message: ServerMessage = { type: "changed", duelId: state.id };
    for (const ws of this.ctx.getWebSockets()) ws.send(JSON.stringify(message));
  }

  private async schedule(): Promise<void> {
    const deadline = this.state?.deadline;
    if (deadline) await this.ctx.storage.setAlarm(deadline + 1);
    else await this.ctx.storage.deleteAlarm();
  }
}
