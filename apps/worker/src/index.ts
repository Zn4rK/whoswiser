import { Hono } from "hono";
import { ZodError } from "zod";
import {
  AnswerRequestSchema,
  GameError,
  HTTP_STATUS,
  PickCategoryRequestSchema,
  ReportRequestSchema,
  planNextSet,
  poolCatalog,
  poolOverview,
  PoolStartRequestSchema,
  SignUpRequestSchema,
  type ErrorCode,
  type PoolNext,
  type Session,
  type User,
} from "@klokduell/shared";
import { bankSv } from "@klokduell/shared/bank";
import { signToken, verifyToken } from "./auth";
import { directoryStub, duelStub, setStub, STATS_SHARDS, statsShard, statsStub, userStub, type Env } from "./env";
import { unwrap } from "./result";

export { DirectoryDO } from "./directory-do";
export { LadderDO } from "./ladder-do";
export { StatsDO } from "./stats-do";
export { DuelDO } from "./duel-do";
export { SetDO } from "./set-do";
export { UserDO } from "./user-do";

type App = { Bindings: Env; Variables: { userId: string } };
const catalog = poolCatalog(bankSv);
const fail = (code: ErrorCode, message: string = code) => Response.json({ error: { code, message } }, { status: HTTP_STATUS[code] });

const app = new Hono<App>().basePath("/api");

app.onError((error) => {
  if (error instanceof GameError) return fail(error.code, error.message);
  if (error instanceof ZodError || error instanceof SyntaxError) return fail("bad_request", error.message);
  console.error(error);
  return Response.json({ error: { code: "bad_request", message: "Internal error" } }, { status: 500 });
});
app.notFound(() => fail("not_found"));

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

/** Public on purpose: a newcomer sees who is challenging them before picking a name. */
app.get("/invites/:code", async (c) => {
  const duelId = await duelIdFor(c.env, c.req.param("code"));
  const viewer = await verifyToken(c.req.header("Authorization")?.replace(/^Bearer /, ""), c.env.AUTH_SECRET);
  return c.json(await unwrap(duelStub(c.env, duelId).invite(viewer ?? "")));
});

/** Reviewer endpoints, behind their own secret. Closed entirely when ADMIN_TOKEN is not set. */
app.use("/admin/*", async (c, next) => {
  const given = c.req.header("Authorization")?.replace(/^Bearer /, "");
  if (!c.env.ADMIN_TOKEN || given !== c.env.ADMIN_TOKEN) throw new GameError("unauthorized");
  await next();
});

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

/** Everything below needs a token. WebSockets can't set headers, so `?token=` is accepted too. */
app.use("*", async (c, next) => {
  const token = c.req.header("Authorization")?.replace(/^Bearer /, "") ?? c.req.query("token");
  const userId = await verifyToken(token, c.env.AUTH_SECRET);
  if (!userId) throw new GameError("unauthorized");
  c.set("userId", userId);
  await next();
});

const me = async (c: { env: Env; var: { userId: string } }): Promise<User> => {
  const user = await userStub(c.env, c.var.userId).profile();
  if (!user) throw new GameError("unauthorized", "Unknown user");
  return user;
};

app.get("/me", async (c) => c.json(await me(c)));
app.get("/duels", async (c) => c.json(await userStub(c.env, c.var.userId).listDuels()));

app.post("/duels", async (c) => {
  const id = crypto.randomUUID();
  const code = await directoryStub(c.env).claim(id);
  return c.json(await duelStub(c.env, id).create(id, code, [await me(c)]));
});

app.get("/duels/:id", async (c) => c.json(await unwrap(duelStub(c.env, c.req.param("id")).view(c.var.userId))));

app.post("/duels/:id/category", async (c) => {
  const { category } = PickCategoryRequestSchema.parse(await c.req.json());
  return c.json(await unwrap(duelStub(c.env, c.req.param("id")).pick(c.var.userId, category)));
});

app.post("/duels/:id/reveal", async (c) => c.json(await unwrap(duelStub(c.env, c.req.param("id")).reveal(c.var.userId))));

app.post("/duels/:id/answer", async (c) => {
  const request = AnswerRequestSchema.parse(await c.req.json());
  return c.json(await unwrap(duelStub(c.env, c.req.param("id")).answer(c.var.userId, request)));
});

app.post("/duels/:id/rematch", async (c) => {
  const id = crypto.randomUUID();
  const code = await directoryStub(c.env).claim(id);
  return c.json(await unwrap(duelStub(c.env, c.req.param("id")).rematch(c.var.userId, id, code)));
});

app.get("/duels/:id/ws", async (c) => {
  if (c.req.header("Upgrade") !== "websocket") return fail("bad_request", "Expected a WebSocket upgrade");
  const url = new URL(c.req.url);
  url.search = `?user=${c.var.userId}`;
  return duelStub(c.env, c.req.param("id")).fetch(new Request(url, c.req.raw));
});

app.post("/invites/:code/join", async (c) => {
  const duelId = await duelIdFor(c.env, c.req.param("code"));
  return c.json(await unwrap(duelStub(c.env, duelId).join(await me(c))));
});

app.post("/reports", async (c) => {
  const request = ReportRequestSchema.parse(await c.req.json());
  const result = await unwrap(userStub(c.env, c.var.userId).report(request));
  if (result.accepted) await statsStub(c.env, request.questionId).report(request.questionId, request.reason, request.note ?? "");
  return c.json(result);
});

app.get("/profile", async (c) => c.json(await userStub(c.env, c.var.userId).profileView()));

const poolProgress = async (env: Env, userId: string) => {
  const [state, quarantined] = await Promise.all([userStub(env, userId).poolState(), directoryStub(env).quarantined()]);
  return { played: new Set(state.played), started: new Set(state.started), seen: new Set(state.seen), blocked: new Set(quarantined) };
};

app.get("/pool", async (c) => c.json(poolOverview(catalog, (await poolProgress(c.env, c.var.userId)).played)));

/** The next set in a category, or of the mixed sets when the body names none. */
app.post("/pool/next", async (c) => {
  const { category = null } = PoolStartRequestSchema.parse(await c.req.json().catch(() => ({})));
  const plan = planNextSet(catalog, category, await poolProgress(c.env, c.var.userId), () => 0);
  if (plan.ticket) plan.ticket.answered = await setStub(c.env, plan.ticket.setId).progress(plan.ticket.setId, c.var.userId);
  return c.json<PoolNext>(plan);
});

app.post("/pool/sets/:id/reveal", async (c) => {
  const id = c.req.param("id");
  return c.json(await unwrap(setStub(c.env, id).reveal(id, c.var.userId)));
});

app.post("/pool/sets/:id/answer", async (c) => {
  const id = c.req.param("id");
  const request = AnswerRequestSchema.parse(await c.req.json());
  return c.json(await unwrap(setStub(c.env, id).answer(id, c.var.userId, request)));
});

app.get("/pool/sets/:id/result", async (c) => {
  const id = c.req.param("id");
  return c.json(await unwrap(setStub(c.env, id).result(id, c.var.userId)));
});

export default app;
