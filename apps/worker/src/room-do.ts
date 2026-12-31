import { SqliteDurableObject } from "durable-db/db";
import {
  setRoomMaps, type MapPoint, advanceRoom, cancelRoom, confirmMapSupport, createRoom, GameError, joinRoom, rematchRoom, removeRoomGuest, roomAnswer,
  parseLanguage, roomLanguage, roomLanguages, RoomCommandSchema, roomPersonalView, roomView, selectRoomQuiz, setHostParticipation, voteRoom,
  type Bank, type Language, type Room, type RoomDeparture, type RoomView, type User, type RoomVote, type SavedQuiz,
} from "@whoswiser/shared";
import { bankIn, sharedBank } from "./catalog";
import { verifyToken } from "./auth";
import { directoryStub, userStub, type Env } from "./env";
import { attempt, type Result } from "./result";
import { drawMaps } from "./map-questions";
import { prepareQuiz } from "./room-quizzes";

interface Seat { ticket?: string; host?: string; mapSupport?: boolean }

/** Draws what everybody in the room can read, with the text for the TV. */
const textsOf = (room: Room): Bank => ({ ...pick(sharedBank(roomLanguages(room))), byId: bankIn(roomLanguage(room)).byId });
const pick = ({ all, categories, byCategory }: Bank) => ({ all, categories, byCategory });

/** One writer per code. Hibernation preserves socket attachments, SQLite preserves the game. */
export class RoomDO extends SqliteDurableObject<Env> {
  migrations = {
    "0001_room": { chunks: [["CREATE TABLE room (id INTEGER PRIMARY KEY CHECK(id=1), state TEXT NOT NULL)"]] },
    "0002_questions": { chunks: [["CREATE TABLE room_questions (id INTEGER PRIMARY KEY CHECK(id=1), items TEXT NOT NULL)"]] },
    "0003_departures": { chunks: [["CREATE TABLE room_departures (ticket TEXT PRIMARY KEY, code INTEGER NOT NULL)"]] },
  };
  private room?: Room;
  private savedQuestions?: Room["questions"];
  private disposed = false;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    // A mistyped code must not provision tables or a migration journal.
    ctx.blockConcurrencyWhile(async () => {
      if (!this.sql.exec("SELECT 1 FROM sqlite_master WHERE name='room'").toArray().length) return;
      await this.ensureMigrations();
      const row = this.sql.exec<{ state: string; items: string | null }>(
        "SELECT state, items FROM room LEFT JOIN room_questions USING (id) WHERE id=1",
      ).toArray()[0];
      if (row) {
        const room: Room = JSON.parse(row.state);
        // A room predating 0002 still has its questions in state until its next move.
        if (row.items) this.savedQuestions = room.questions = JSON.parse(row.items);
        this.room = room;
      }
    });
  }

  private save(room: Room) {
    // The question list changes only on creation, quiz selection or a new draw.
    // Keep an answer write small even for a long quiz with hundreds of facts.
    const { questions, ...state } = room;
    if (questions !== this.savedQuestions) {
      this.sql.exec("INSERT INTO room_questions VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET items=excluded.items", JSON.stringify(questions));
      this.savedQuestions = questions;
    }
    this.sql.exec("INSERT INTO room VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET state=excluded.state", JSON.stringify(state));
    this.room = room;
  }

  async create(code: string, host: string, blocked: string[], language: Language, playingName?: string): Promise<RoomView | null> {
    return this.ctx.blockConcurrencyWhile(async () => {
      if (this.room || this.disposed) return null;
      await this.ensureMigrations();
      const now = Date.now();
      const room = createRoom(code, host, bankIn(language), new Set(blocked), Math.random, now);
      room.language = language;
      if (playingName !== undefined) joinRoom(room, host, playingName);
      this.save(room);
      await this.ctx.storage.setAlarm(room.expiresAt);
      return roomView(room, now, host);
    });
  }

  private loaded(now: number): Room {
    if (!this.room || this.room.expiresAt <= now) throw new GameError("not_found");
    return this.room;
  }

  view(ticket?: string): Result<RoomView> {
    const now = Date.now();
    return attempt(() => {
      const room = this.loaded(now);
      if (ticket && ticket !== room.host && this.departureCode(ticket)) throw new GameError("unauthorized");
      return roomView(room, now, ticket, bankIn);
    });
  }

  join(ticket: string, name: string, language?: Language, mapSupport?: boolean) {
    return this.move(ticket, (room) => {
      if (this.departureCode(ticket)) throw new GameError("unauthorized");
      return joinRoom(room, ticket, name, language, mapSupport);
    });
  }

  // Keep retired tickets out of the hot room snapshot and across rematches and hibernation.
  private departureCode(ticket: string) {
    return this.sql.exec<{ code: number }>("SELECT code FROM room_departures WHERE ticket=?", ticket).toArray()[0]?.code;
  }

  async removeGuest(actor: string, action: RoomDeparture, game: number) {
    const active = this.room;
    // Only the last guest in an active quiz needs a fresh draw. Recheck the
    // edition and permissions in move after any concurrent host command.
    const redraw = active && active.players.length === 1 && active.index >= 0
      && (actor === active.host || actor === active.players[0]!.ticket);
    const blocked = redraw ? await directoryStub(this.env).quarantined() : [];
    return this.move(actor, (room, now) => {
      const ticket = removeRoomGuest(room, actor, action, bankIn(roomLanguage(room)), new Set(blocked), Math.random, now);
      const code = action.type === "kick" ? 4003 : 4002;
      this.sql.exec("INSERT INTO room_departures VALUES (?, ?)", ticket, code);
      for (const ws of this.ctx.getWebSockets("guest")) {
        if ((ws.deserializeAttachment() as Seat).ticket === ticket) this.closeGuest(ws, code);
      }
      return true;
    }, game, true);
  }

  private closeGuest(ws: WebSocket, code: number) {
    ws.serializeAttachment({});
    if (ws.readyState === WebSocket.OPEN) ws.close(code, code === 4003 ? "Removed from room" : "Left room");
  }

  participation(host: User, play: boolean, game: number, name?: string) {
    return this.move(host.id, (room) => setHostParticipation(room, host, play, name), game);
  }

  rematch(host: string, game: number, blocked: string[]) {
    return this.move(host, (room, now) => rematchRoom(room, host, game, bankIn(roomLanguage(room)), new Set(blocked), Math.random, now));
  }

  cancel(host: string, game: number, blocked: string[]) {
    return this.move(host, (room, now) => cancelRoom(room, host, game, bankIn(roomLanguage(room)), new Set(blocked), Math.random, now));
  }

  async selectQuiz(host: string, game: number, quiz: SavedQuiz | "2026" | null, count?: number) {
    const history = quiz === "2026" && this.room?.host === host ? await userStub(this.env, host).roomHistory() : undefined;
    return this.move(host, room => selectRoomQuiz(room, host,
      quiz && prepareQuiz(quiz, roomLanguage(room), count, [...(history?.yearSeen ?? []), ...(room.yearSeen ?? [])])), game, true);
  }

  maps(host: string, enabled: boolean, game: number) {
    return this.move(host, room => setRoomMaps(room, host, enabled), game, true);
  }

  pin(ticket: string, index: number, pin: MapPoint, game: number) {
    return this.move(ticket, (room, now) => roomAnswer(room, ticket, index, 0, now, pin), game);
  }

  vote(ticket: string, vote: RoomVote, game: number) {
    return this.move(ticket, (room) => voteRoom(room, ticket, vote), game);
  }

  answer(ticket: string, index: number, choice: number, game: number) {
    return this.move(ticket, (room, now) => roomAnswer(room, ticket, index, choice, now), game);
  }

  async next(host: string, index: number, game: number) {
    // One history read per draw. Recheck the room and game after the RPC.
    const history = index === -1 && this.room?.host === host && this.room.index === -1 && !this.room.quiz
      ? await userStub(this.env, host).roomHistory() : undefined;
    return this.move(host, (room, now) => {
      const draw = room.index === -1 && !room.quiz ? {
        bank: textsOf(room), rng: Math.random, history: history?.seen,
        maps: (count: number) => drawMaps(roomLanguage(room), [...(history?.mapSeen ?? []), ...(room.mapSeen ?? [])], count),
      } : undefined;
      advanceRoom(room, host, index, now, draw);
      const shown = room.questions[room.index];
      if (shown?.id || shown?.map || shown?.yearIndex !== undefined) {
        const owner = userStub(this.env, host);
        this.ctx.waitUntil(shown.map ? owner.rememberRoomQuestion("map", shown.map.key)
          : shown.id ? owner.rememberRoomQuestion("regular", shown.id)
          : owner.rememberRoomQuestion("year", String(shown.yearIndex)));
      }
      return true;
    }, game);
  }

  /** No awaits between checking a room and recording a move. One write per accepted move. */
  private move(ticket: string, update: (room: Room, now: number) => boolean, game?: number, allGuests = false): Result<RoomView> {
    return attempt(() => {
      const now = Date.now();
      const room = this.loaded(now);
      if (game !== undefined && game !== (room.game ?? 1)) throw new GameError("wrong_question");
      const previousIndex = room.index;
      const changed = update(room, now);
      const view = roomView(room, now, ticket, bankIn);
      if (changed) {
        this.save(room);
        // Only a new question needs a deadline. An early reveal is immediate.
        const advanced = room.index !== previousIndex;
        if (advanced) this.schedule(room, view);
        this.broadcast(room, view, allGuests || advanced || view.phase === "reveal");
      }
      return view;
    });
  }

  private schedule(room: Room, view: RoomView) {
    const deadline = view.phase === "question" ? room.startsAt + view.question!.timeLimitMs : room.expiresAt;
    this.ctx.waitUntil(this.ctx.storage.setAlarm(Math.min(deadline, room.expiresAt)));
  }

  private send(ws: WebSocket, payload: string) {
    // A dropped screen must never interrupt the other players' delivery.
    try { if (ws.readyState === WebSocket.OPEN) ws.send(payload); } catch { /* closing */ }
  }

  private broadcast(room: Room, view: RoomView, allGuests: boolean) {
    // An English guest can trigger a broadcast in a Swedish room (and vice versa).
    // Always start with the TV text and order, never the sender's translated question.
    const snapshot = view.language === roomLanguage(room)
      ? roomPersonalView(room, view) : roomView(room, view.serverNow);
    const screen = JSON.stringify(snapshot);
    // Both receive live counts. Only a verified host may see their own locked answer.
    const player = room.players.find((p) => p.ticket === room.host);
    const hostScreen = player || room.quiz || snapshot.mapAvailable === false
      ? JSON.stringify(roomPersonalView(room, snapshot, player, undefined, true)) : screen;
    for (const ws of this.ctx.getWebSockets("display")) {
      const seat = ws.deserializeAttachment() as Seat;
      this.send(ws, seat.host === room.host ? hostScreen : screen);
    }
    // Only the host and TV need live counts. A guest receives their own ack
    // and the question, reveal and final board, independent of audience size.
    if (!allGuests) return;
    const guests = new Map(room.players.map((p) => [p.ticket, p]));
    for (const ws of this.ctx.getWebSockets("guest")) {
      const ticket = (ws.deserializeAttachment() as Seat).ticket;
      if (!ticket) continue; // wait for the identification frame
      const me = guests.get(ticket);
      this.send(ws, me ? JSON.stringify(roomPersonalView(room, snapshot, me, bankIn)) : screen);
    }
  }

  async fetch(request: Request) {
    const role = new URL(request.url).searchParams.get("role");
    const header = request.headers.get("Authorization");
    const user = header ? await verifyToken(header.replace(/^Bearer /, ""), this.env) : null;
    const initial = this.view(user ?? undefined);
    if (!initial.ok) return new Response("Unknown room", { status: 404 });
    if (header && (role === "guest" || user !== this.room?.host)) return new Response("Not the host", { status: 403 });
    const pair = new WebSocketPair();
    const ws = pair[1];
    this.ctx.acceptWebSocket(ws, [role === "guest" ? "guest" : "display"]);
    ws.serializeAttachment(user ? { host: user } : {});
    // Only guests wait for the identification frame. Host rights are fixed on upgrade.
    if (role !== "guest") this.send(ws, JSON.stringify(initial.value));
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const fail = (code: string, message = code) => this.send(ws, JSON.stringify({ error: { code, message } }));
    if (typeof data !== "string" || data.length > 512) return fail("bad_request");
    let raw: unknown;
    try { raw = JSON.parse(data); } catch { return fail("bad_request"); }
    const parsed = RoomCommandSchema.safeParse(raw);
    if (!parsed.success) return fail("bad_request");
    const command = parsed.data;
    const seat = ws.deserializeAttachment() as Seat;
    const guest = this.ctx.getTags(ws).includes("guest");
    let result: Result<RoomView>;
    switch (command.type) {
      case "guest": {
        if (!guest || seat.ticket) return fail("unauthorized");
        const code = this.room && this.departureCode(command.ticket);
        if (code) return this.closeGuest(ws, code);
        result = this.move(command.ticket, room =>
          confirmMapSupport(room.players.find(p => p.ticket === command.ticket), command.mapSupport));
        // Attach after any broadcast so identification gets exactly one snapshot.
        if (result.ok) ws.serializeAttachment({ ticket: command.ticket, mapSupport: command.mapSupport });
        break;
      }
      case "next":
        if (!seat.host) return fail("unauthorized");
        result = await this.next(seat.host, command.index, command.game);
        if (result.ok) return; // the broadcast is the ack
        break;
      case "join":
        if (!seat.ticket) return fail("unauthorized");
        result = this.join(seat.ticket, command.name, command.language === undefined ? undefined : parseLanguage(command.language), command.mapSupport ?? seat.mapSupport);
        break;
      case "vote": {
        const ticket = seat.host ?? seat.ticket;
        if (!ticket) return fail("unauthorized");
        let changed = false;
        result = this.move(ticket, (room) => {
          changed = voteRoom(room, ticket, { categories: command.categories, count: command.count });
          return changed;
        }, command.game);
        if (result.ok && changed && seat.host) return;
        break;
      }
      case "pin":
      case "answer": {
        const ticket = seat.host ?? seat.ticket;
        if (!ticket) return fail("unauthorized");
        const previous = this.room?.players.find((p) => p.ticket === ticket)?.choice;
        result = command.type === "pin"
          ? this.pin(ticket, command.index, { x: command.x, y: command.y }, command.game)
          : this.answer(ticket, command.index, command.choice, command.game);
        // A new host answer is acknowledged by the live count. Guests only
        // receive a broadcast on reveal. A retry always needs a direct reply.
        if (previous === null && result.ok && (seat.host || result.value.phase === "reveal")) return;
        break;
      }
    }
    if (result.ok) this.send(ws, JSON.stringify(result.value));
    else fail(result.code, result.message);
  }

  async webSocketClose(ws: WebSocket, code: number) {
    ws.close(code === 1005 || code === 1006 ? 1000 : code);
  }

  async erase(userId: string): Promise<void> {
    // An expired room code may already have been assigned to a different host.
    if (this.room?.host === userId) await this.dispose();
  }

  private async dispose(): Promise<void> {
    this.disposed = true;
    this.room = undefined;
    this.savedQuestions = undefined;
    for (const ws of this.ctx.getWebSockets()) {
      if (ws.readyState === WebSocket.OPEN) ws.close(4004, "Room expired");
    }
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  async alarm() {
    const room = this.room;
    const now = Date.now();
    if (!room || room.expiresAt <= now) {
      if (room) this.ctx.waitUntil(userStub(this.env, room.host).forgetRoom(room.code));
      await this.dispose();
      return;
    }
    const view = roomView(room, now);
    if (view.phase === "reveal" && view.answered < view.players.length) this.broadcast(room, view, true);
    this.schedule(room, view);
  }
}
