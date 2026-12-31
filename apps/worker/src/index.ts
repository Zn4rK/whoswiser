import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { ZodError } from "zod";
import {
  AnswerRequestSchema,
  CODE_ALPHABET,
  randomCode,
  RoomAnswerSchema, RoomJoinSchema, RoomPinSchema, RoomMapsSchema,
  RoomCancelSchema,
  RoomCodeSchema,
  RoomCreateSchema,
  RoomKickSchema,
  RoomLeaveSchema,
  RoomNextSchema,
  RoomParticipationSchema,
  RoomRematchSchema,
  RoomTicketSchema,
  RoomVoteRequestSchema,
  SaveQuizSchema,
  SelectQuizSchema,
  DeleteQuizSchema,
  GameError,
  HTTP_STATUS,
  LANGUAGE_HEADER,
  parseLanguage,
  PickCategoryRequestSchema,
  ReportRequestSchema,
  planNextSet,
  poolOverview,
  PoolStartRequestSchema,
  SignUpRequestSchema,
  UpdateProfileSchema,
  type ErrorCode,
  type Language,
  type PoolNext,
  type Session,
  type User,
} from "@whoswiser/shared";
import { friends, moderation } from "./social-api";
import { permittedText } from "./social-content";
import { identity } from "./identity";
export { AccountDO } from "./account-do";
import { authenticate, signToken, verifyToken, type Viewer } from "./auth";
import { catalogIn, languageList } from "./catalog";
import { directoryStub, duelStub, roomStub, setStub, STATS_SHARDS, statsShard, statsStub, userStub, type Env } from "./env";
import { unwrap } from "./result";
import { ANSWER_STREAM } from "./record";

export { SocialDO } from "./social-do";
export { RoomDO } from "./room-do";
export { DirectoryDO } from "./directory-do";
export { LadderDO } from "./ladder-do";
export { StatsDO } from "./stats-do";
export { DuelDO } from "./duel-do";
export { SetDO } from "./set-do";
export { UserDO } from "./user-do";

type App = { Bindings: Env; Variables: { userId: string; viewer: Viewer; language: Language } };
const fail = (code: ErrorCode, message: string = code) => Response.json({ error: { code, message } }, { status: HTTP_STATUS[code] });

const app = new Hono<App>().basePath("/api");

app.onError((error) => {
  if (error instanceof GameError) return fail(error.code, error.message);
  if (error instanceof ZodError || error instanceof SyntaxError) return fail("bad_request", error.message);
  console.error(error);
  return Response.json({ error: { code: "bad_request", message: "Internal error" } }, { status: 500 });
});
app.notFound(() => fail("not_found"));

// Only a complete, multi-question quiz can exceed the normal command budget.
const limit = (maxSize: number) => bodyLimit({
  maxSize,
  onError: () => fail("bad_request", "Request too large"),
});
const commandLimit = limit(16 * 1024);
const quizLimit = limit(96 * 1024);
app.use("*", (c, next) => c.req.method === "POST" && c.req.path === "/api/rooms/quizzes"
  ? quizLimit(c, next) : commandLimit(c, next));
app.use("*", async (c, next) => {
  if (!c.env.AUTH_SECRET) return c.json({ error: { code: "bad_request", message: "Missing server configuration" } }, 503);
  await next();
});

/** Each request says which language this player reads. Apps without the setting get Swedish. */
app.use("*", async (c, next) => {
  c.set("language", parseLanguage(c.req.header(LANGUAGE_HEADER)));
  await next();
});

app.get("/languages", (c) => {
  c.header("Cache-Control", "public, max-age=3600");
  return c.json(languageList());
});

app.route("/auth", identity);

app.post("/users", async (c) => {
  const { name } = SignUpRequestSchema.parse(await c.req.json());
  const user: User = { id: crypto.randomUUID(), name };
  await userStub(c.env, user.id).create(user);
  return c.json<Session>({ user, token: await signToken(user.id, c.env.AUTH_SECRET) });
});

const duelIdFor = async (env: Env, code: string) => {
  const duelId = await directoryStub(env).lookup(code);
  if (!duelId) throw new GameError("not_found", "Unknown invite code");
  return duelId;
};

/** A public code previews the host before sign-in. Joining always needs an account. */
app.get("/invites/:code", async (c) => {
  const duelId = await duelIdFor(c.env, c.req.param("code"));
  const viewer = await verifyToken(c.req.header("Authorization")?.replace(/^Bearer /, ""), c.env);
  return c.json(await unwrap(duelStub(c.env, duelId).invite(viewer ?? "")));
});

/** Review endpoints are closed by default. Never put a moderator token in a client. */
app.use("/admin/*", async (c, next) => {
  const given = c.req.header("Authorization")?.replace(/^Bearer /, "");
  const social = /^\/api\/admin\/social(?:\/|$)/.test(c.req.path);
  const required = (social && c.env.SOCIAL_MODERATOR_TOKEN) || c.env.ADMIN_TOKEN;
  if (!required || given !== required) throw new GameError("unauthorized");
  await next();
});

app.route("/admin/social", moderation);

/** Reported, quarantined and statistically suspicious questions, most reported first. */
app.get("/admin/questions", async (c) => {
  const shards = await Promise.all(Array.from({ length: STATS_SHARDS }, (_, shard) => statsShard(c.env, shard).review()));
  const total = (row: { reports: Record<string, number | undefined> }) => Object.values(row.reports).reduce<number>((sum, n) => sum + (n ?? 0), 0);
  return c.json(shards.flat().sort((a, b) => Number(b.quarantined) - Number(a.quarantined) || total(b) - total(a)));
});

/** Puts a quarantined question back in rotation; the reports so far stop counting. */
app.post("/admin/questions/:id/clear", async (c) => {
  const id = c.req.param("id");
  return c.json(await unwrap(statsStub(c.env, id).clear(id)));
});

// A QR guest needs no permanent user. Tickets never travel in links or Cast messages.
app.use("/rooms/*", async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  await next();
});

app.get("/rooms/:code/ws", async (c) => {
  if (c.req.header("Upgrade") !== "websocket") return fail("bad_request", "Expected a WebSocket upgrade");
  if (c.req.query("role") === "host" && !c.req.header("Authorization")) return fail("app_required");
  return roomStub(c.env, RoomCodeSchema.parse(c.req.param("code"))).fetch(c.req.raw);
});

// A host plays under their authenticated account UUID, never a client-supplied ID.
// The guest ticket schema excludes UUIDs, including in WebSocket commands.
async function roomSeat(headers: Headers, env: Env): Promise<string | undefined> {
  const ticket = headers.get("X-Room-Ticket");
  if (ticket !== null) return RoomTicketSchema.parse(ticket);
  const bearer = headers.get("Authorization");
  if (!bearer) return undefined;
  const id = await verifyToken(bearer.replace(/^Bearer /, ""), env);
  if (!id) throw new GameError("unauthorized");
  return id;
}

app.get("/rooms/:code", async (c, next) => {
  if (c.req.param("code") === "quizzes") return next(); // Private library below the app and account gates.
  const ticket = await roomSeat(c.req.raw.headers, c.env);
  return c.json(await unwrap(roomStub(c.env, RoomCodeSchema.parse(c.req.param("code"))).view(ticket)));
});

app.post("/rooms/:code/join", async (c) => {
  const ticket = RoomTicketSchema.parse(c.req.header("X-Room-Ticket"));
  const { name, mapSupport } = RoomJoinSchema.parse(await c.req.json());
  return c.json(await unwrap(roomStub(c.env, RoomCodeSchema.parse(c.req.param("code"))).join(ticket, name, c.req.header(LANGUAGE_HEADER) ? c.var.language : undefined, mapSupport)));
});

app.post("/rooms/:code/leave", async (c) => {
  const header = c.req.header("X-Room-Ticket");
  if (!header) throw new GameError("unauthorized");
  const ticket = RoomTicketSchema.parse(header);
  const { game } = RoomLeaveSchema.parse(await c.req.json());
  const stub = roomStub(c.env, RoomCodeSchema.parse(c.req.param("code")));
  return c.json(await unwrap(stub.removeGuest(ticket, { type: "leave" }, game)));
});

app.post("/rooms/:code/vote", async (c) => {
  const ticket = await roomSeat(c.req.raw.headers, c.env);
  if (!ticket) throw new GameError("unauthorized");
  const { game, ...vote } = RoomVoteRequestSchema.parse(await c.req.json());
  return c.json(await unwrap(roomStub(c.env, RoomCodeSchema.parse(c.req.param("code"))).vote(ticket, vote, game)));
});

app.post("/rooms/:code/pin", async (c) => {
  const ticket = await roomSeat(c.req.raw.headers, c.env);
  if (!ticket) throw new GameError("unauthorized");
  const { index, x, y, game } = RoomPinSchema.parse(await c.req.json());
  return c.json(await unwrap(roomStub(c.env, RoomCodeSchema.parse(c.req.param("code"))).pin(ticket, index, { x, y }, game)));
});

app.post("/rooms/:code/answer", async (c) => {
  const ticket = await roomSeat(c.req.raw.headers, c.env);
  if (!ticket) throw new GameError("unauthorized");
  const { index, choice, game } = RoomAnswerSchema.parse(await c.req.json());
  return c.json(await unwrap(roomStub(c.env, RoomCodeSchema.parse(c.req.param("code"))).answer(ticket, index, choice, game)));
});

// Aggregate only elapsed times. No extra storage, queries or user data in the header.
app.post("/pool/next", async (c, next) => {
  const start = Date.now();
  await next();
  c.header("Server-Timing", `worker;dur=${Date.now() - start}`, { append: true });
});

/** Everything below needs a token. WebSockets can't set headers, so `?token=` is accepted too. */
app.use("*", async (c, next) => {
  const socket = c.req.header("Upgrade") === "websocket" && c.req.path.endsWith("/ws") && !c.req.path.startsWith("/api/friends");
  const token = c.req.header("Authorization")?.replace(/^Bearer /, "") ?? (socket ? c.req.query("token") : undefined);
  const start = Date.now();
  const viewer = await authenticate(token, c.env);
  if (!viewer) throw new GameError("unauthorized");
  if (c.req.path === "/api/pool/next") c.header("Server-Timing", `auth;dur=${Date.now() - start}`);
  c.set("userId", viewer.id);
  c.set("viewer", viewer);
  await next();
});

app.route("/friends", friends);

const requireAccount: import("hono").MiddlewareHandler<App> = async (c, next) => {
  if (!c.var.viewer.provider) throw new GameError("account_required");
  await next();
};

const me = async (c: { env: Env; var: { userId: string } }): Promise<User> => {
  const user = await userStub(c.env, c.var.userId).profile();
  if (!user) throw new GameError("unauthorized", "Unknown user");
  return user;
};

// The remaining room routes are host-only. Reject browsers before contacting
// any Durable Objects. The client marker can be forged outside a browser,
// so the signed token and room ownership checks are still required.
app.use("/rooms/*", async (c, next) => {
  const headers = c.req.raw.headers;
  const client = headers.get("X-WhosWiser-Client");
  if ((client !== "ios" && client !== "android") || headers.has("Origin") ||
      Array.from(headers.keys()).some((name) => /^sec-fetch-/i.test(name))) {
    return fail("app_required", "Öppna appen för att skapa och leda ett soffquiz.");
  }
  await next();
});

app.on("POST", ["/rooms", "/rooms/"], async (c) => {
  // An empty request creates a moderator-only seat.
  const body = await c.req.text();
  const { play } = RoomCreateSchema.parse(body ? JSON.parse(body) : {});
  const [host, blocked] = await Promise.all([me(c), directoryStub(c.env).quarantined()]);
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomCode(CODE_ALPHABET, 6, () => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32);
    const room = await roomStub(c.env, code).create(code, host.id, blocked, c.var.language, play ? host.name : undefined);
    if (!room) continue;
    if (!await userStub(c.env, host.id).trackRoom(code)) {
      await roomStub(c.env, code).erase(host.id);
      throw new GameError("unauthorized");
    }
    return c.json(room);
  }
  throw new Error("Unable to allocate a room");
});

app.get("/rooms/quizzes", requireAccount, async (c) => c.json(await userStub(c.env, c.var.userId).listQuizzes()));

app.post("/rooms/quizzes", requireAccount, async (c) => {
  const input = SaveQuizSchema.parse(await c.req.json());
  if (!permittedText(input.title) || input.questions.some(q =>
    !permittedText(q.text) || !q.choices.every(permittedText) || (q.explanation && !permittedText(q.explanation)))) {
    throw new GameError("social_content");
  }
  return c.json(await unwrap(userStub(c.env, c.var.userId).saveQuiz(input)));
});

app.post("/rooms/quizzes/:id/delete", requireAccount, async (c) => {
  const id = SaveQuizSchema.shape.id.unwrap().parse(c.req.param("id"));
  DeleteQuizSchema.parse(await c.req.json());
  await userStub(c.env, c.var.userId).deleteQuiz(id);
  return c.json({ ok: true });
});

app.post("/rooms/:code/quiz", async (c) => {
  const code = RoomCodeSchema.parse(c.req.param("code"));
  const { game, quizId, count } = SelectQuizSchema.parse(await c.req.json());
  const { id, provider } = c.var.viewer;
  const stub = roomStub(c.env, code);
  if (quizId === null || quizId === "2026") return c.json(await unwrap(stub.selectQuiz(id, game, quizId, count)));
  if (!provider) throw new GameError("account_required");
  const quiz = await unwrap(userStub(c.env, id).savedQuiz(quizId));
  return c.json(await unwrap(stub.selectQuiz(id, game, quiz)));
});

app.post("/rooms/:code/maps", async (c) => {
  const { game, enabled } = RoomMapsSchema.parse(await c.req.json());
  return c.json(await unwrap(roomStub(c.env, RoomCodeSchema.parse(c.req.param("code"))).maps(c.var.userId, enabled, game)));
});

app.post("/rooms/:code/participation", async (c) => {
  const { play, game, name } = RoomParticipationSchema.parse(await c.req.json());
  const stub = roomStub(c.env, RoomCodeSchema.parse(c.req.param("code")));
  return c.json(await unwrap(stub.participation(await me(c), play, game, name)));
});

app.post("/rooms/:code/rematch", async (c) => {
  const { game } = RoomRematchSchema.parse(await c.req.json());
  const stub = roomStub(c.env, RoomCodeSchema.parse(c.req.param("code")));
  return c.json(await unwrap(stub.rematch(c.var.userId, game, await directoryStub(c.env).quarantined())));
});

app.post("/rooms/:code/cancel", async (c) => {
  const { game } = RoomCancelSchema.parse(await c.req.json());
  const stub = roomStub(c.env, RoomCodeSchema.parse(c.req.param("code")));
  return c.json(await unwrap(stub.cancel(c.var.userId, game, await directoryStub(c.env).quarantined())));
});

app.post("/rooms/:code/kick", async (c) => {
  const { game, name } = RoomKickSchema.parse(await c.req.json());
  const stub = roomStub(c.env, RoomCodeSchema.parse(c.req.param("code")));
  return c.json(await unwrap(stub.removeGuest(c.var.userId, { type: "kick", name }, game)));
});

app.post("/rooms/:code/next", async (c) => {
  const { index, game } = RoomNextSchema.parse(await c.req.json());
  return c.json(await unwrap(roomStub(c.env, RoomCodeSchema.parse(c.req.param("code"))).next(c.var.userId, index, game)));
});

app.get("/me", async (c) => c.json({ ...await me(c), provider: c.var.viewer.provider }));
app.get("/duels", async (c) => c.json(c.var.viewer.provider ? await userStub(c.env, c.var.userId).listDuels() : []));

// Guests may still fetch the home list, but no match, invite acceptance or
// duel socket can be opened until this exact session has a verified identity.
app.use("/duels/*", requireAccount);
app.use("/invites/:code/join", requireAccount);
app.post("/duels", async (c) => {
  const id = crypto.randomUUID();
  const code = await directoryStub(c.env).claim(id);
  return c.json(await duelStub(c.env, id).create(id, code, [await me(c)], undefined, [c.var.language]));
});

app.get("/duels/:id", async (c) => c.json(await unwrap(duelStub(c.env, c.req.param("id")).view(c.var.userId, c.var.language))));

app.post("/duels/:id/category", async (c) => {
  const { category, open } = PickCategoryRequestSchema.parse(await c.req.json());
  const picked = await unwrap(duelStub(c.env, c.req.param("id")).pick(c.var.userId, category, c.var.language, open));
  // The slot clock already ran during the commit and RPC back to this Worker.
  if (picked.question) picked.question.serverNow = Math.max(picked.question.serverNow, Date.now());
  return c.json(picked);
});

app.post("/duels/:id/reveal", async (c) => c.json(await unwrap(duelStub(c.env, c.req.param("id")).reveal(c.var.userId, c.var.language))));

app.post("/duels/:id/answer", async (c) => {
  const request = AnswerRequestSchema.parse(await c.req.json());
  return unwrap(duelStub(c.env, c.req.param("id")).answer(c.var.userId, request, c.var.language, c.req.header("Accept") === ANSWER_STREAM));
});

app.post("/duels/:id/rematch", async (c) => {
  return c.json(await unwrap(duelStub(c.env, c.req.param("id")).rematch(c.var.userId, c.var.language)));
});

app.get("/duels/:id/ws", async (c) => {
  if (c.req.header("Upgrade") !== "websocket") return fail("bad_request", "Expected a WebSocket upgrade");
  const url = new URL(c.req.url);
  url.search = `?user=${c.var.userId}`;
  return duelStub(c.env, c.req.param("id")).fetch(new Request(url, c.req.raw));
});

app.post("/invites/:code/join", async (c) => {
  const duelId = await duelIdFor(c.env, c.req.param("code"));
  return c.json(await unwrap(duelStub(c.env, duelId).join(await me(c), c.var.language)));
});

app.post("/reports", async (c) => {
  const request = ReportRequestSchema.parse(await c.req.json());
  const result = await unwrap(userStub(c.env, c.var.userId).report(request));
  if (result.accepted) await statsStub(c.env, request.questionId).report(request.questionId, request.reason, request.note ?? "", c.var.userId, c.var.language);
  return c.json(result);
});

app.get("/profile", async (c) => c.json(await userStub(c.env, c.var.userId).profileView()));

app.post("/profile", async (c) => {
  // The shared store-review identities have fixed names across review sessions.
  const { id, provider } = c.var.viewer;
  if (provider === "review") throw new GameError("not_found");
  const { name } = UpdateProfileSchema.parse(await c.req.json());
  if (!permittedText(name)) throw new GameError("social_content");
  const user = await unwrap(userStub(c.env, id).rename(name, !!provider));
  return c.json({ ...user, provider });
});

app.get("/progress", async (c) => {
  const progress = await userStub(c.env, c.var.userId).progress(c.var.language);
  if (!progress) throw new GameError("unauthorized");
  c.header("Cache-Control", "private, no-store");
  return c.json(progress);
});

app.get("/pool", async (c) => {
  const { userId } = c.var;
  const state = await userStub(c.env, userId).poolSets();
  const played = new Set(state.played);
  const sets = catalogIn(c.var.language);
  const overview = poolOverview(sets, played);
  const pending = state.started.filter(id => !played.has(id) && sets.byId.get(id)?.category === null);
  if (pending.length) {
    // Reuse the same quarantine and ordering rules as /pool/next. The player's
    // seen-question history only breaks ties between sets they haven't begun.
    const started = new Set(pending);
    const blocked = new Set(await directoryStub(c.env).quarantined());
    const { ticket } = planNextSet(sets, null, { played, started, blocked }, () => 0);
    if (ticket && started.has(ticket.setId)) {
      const answered = await setStub(c.env, ticket.setId).progress(ticket.setId, userId);
      if (answered < ticket.questionCount) overview.resumeMixed = { ...ticket, answered };
    }
  }
  return c.json(overview);
});

/** The next set in a category, or of the mixed sets when the body names none. */
app.post("/pool/next", async (c) => {
  const { category = null, open } = PoolStartRequestSchema.parse(await c.req.json().catch(() => ({})));
  const reads = Date.now();
  const record = (name: string, start: number) =>
    c.header("Server-Timing", `${name};dur=${Date.now() - start}`, { append: true });
  const [state, quarantined] = await Promise.all([
    userStub(c.env, c.var.userId).poolState().then(value => { record("progress", reads); return value; }),
    directoryStub(c.env).quarantined().then(value => { record("quarantine", reads); return value; }),
  ]);
  const plan = planNextSet(catalogIn(c.var.language), category, {
    played: new Set(state.played), started: new Set(state.started),
    seen: new Set(state.seen), blocked: new Set(quarantined),
  }, () => 0);
  if (plan.ticket) {
    const start = Date.now();
    const { setId } = plan.ticket;
    const set = setStub(c.env, setId);
    if (open) {
      plan.question = await unwrap(set.reveal(setId, c.var.userId, c.var.language, "pick"));
      plan.question.serverNow = Math.max(plan.question.serverNow, Date.now());
      plan.ticket.answered = plan.question.index;
    } else {
      plan.ticket.answered = await set.progress(setId, c.var.userId);
    }
    record("set", start);
  }
  return c.json<PoolNext>(plan);
});

app.post("/pool/sets/:id/reveal", async (c) => {
  const id = c.req.param("id");
  return c.json(await unwrap(setStub(c.env, id).reveal(id, c.var.userId, c.var.language)));
});

app.post("/pool/sets/:id/answer", async (c) => {
  const id = c.req.param("id");
  const request = AnswerRequestSchema.parse(await c.req.json());
  return unwrap(setStub(c.env, id).answer(id, c.var.userId, request, c.var.language, c.req.header("Accept") === ANSWER_STREAM));
});

app.get("/pool/sets/:id/result", async (c) => {
  const id = c.req.param("id");
  return c.json(await unwrap(setStub(c.env, id).result(id, c.var.userId, c.var.language)));
});

export default app;
