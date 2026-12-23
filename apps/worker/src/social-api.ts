import { Hono, type Context } from "hono";
import { z } from "zod";
import { type Language, GameError, socialRoutes as api, socialAdminRoutes } from "@whoswiser/shared";
import { digest, type Viewer } from "./auth";
import { accountStub, socialStub, type Env } from "./env";
import { unwrap } from "./result";

type App = { Bindings: Env; Variables: { userId: string; viewer: Viewer; language: Language } };
const service = (c: Context<App>) => socialStub(c.env);
const peer = (c: Context<App>) => z.uuid().parse(c.req.param("id"));
const cursor = z.coerce.number().int().positive();
async function body(c: Context<App>): Promise<unknown> {
  try { return await c.req.json(); }
  catch { throw new GameError("bad_request"); }
}

export const friends = new Hono<App>();
friends.use("*", async (c, next) => {
  if (!c.var.viewer?.provider) throw new GameError("account_required");
  if (c.req.header("Upgrade") !== "websocket") c.header("Cache-Control", "private, no-store");
  await next();
});

friends.get("/", async c => c.json(await unwrap(service(c).list(c.var.userId))));
friends.post("/agree", async c => {
  api.agree.body.parse(await body(c));
  return c.json(await unwrap(service(c).list(c.var.userId, true)));
});
friends.post("/request", async c => {
  const request = z.object({ code: z.string().max(20) }).strict().parse(await body(c));
  const { code } = api.requestFriend.body.parse({ code: request.code.replace(/[\s-]/g, "").toUpperCase() });
  return c.json(await unwrap(service(c).request(c.var.userId, code)));
});
friends.post("/:id/action", async c => {
  const { action } = api.friendAction.body.parse(await body(c));
  return c.json(await unwrap(service(c).action(c.var.userId, peer(c), action)));
});
friends.get("/:id/messages", async c => {
  const before = cursor.optional().parse(c.req.query("before")) ?? Number.MAX_SAFE_INTEGER;
  return c.json(await unwrap(service(c).history(c.var.userId, peer(c), before)));
});
friends.post("/:id/messages", async c => {
  const { nonce, text } = api.sendMessage.body.parse(await body(c));
  return c.json(await unwrap(service(c).send(c.var.userId, peer(c), nonce, text.replace(/\r\n?/g, "\n"))));
});
friends.post("/:id/challenge", async c => {
  const { nonce } = api.inviteFriend.body.parse(await body(c));
  const other = peer(c);
  if (!await accountStub(c.env).hasAccounts(c.var.userId, other)) throw new GameError("not_found");
  return c.json(await unwrap(service(c).challenge(c.var.userId, other, nonce, c.var.language)));
});
friends.post("/:id/read", async c => {
  const { through } = api.readChat.body.parse(await body(c));
  return c.json(await unwrap(service(c).read(c.var.userId, peer(c), through)));
});
friends.post("/:id/report", async c => {
  const report = api.friendReport.body.parse(await body(c));
  return c.json(await unwrap(service(c).report(c.var.userId, peer(c), report)));
});
friends.get("/ws", async c => {
  const token = c.req.header("Authorization")?.replace(/^Bearer /, "");
  if (!token || c.req.header("Upgrade") !== "websocket") throw new GameError("bad_request");
  // Forward neither the bearer nor any untrusted caller-supplied identity headers.
  return service(c).fetch("https://friends.internal/ws", {
    headers: { Upgrade: "websocket", "X-User": c.var.userId, "X-Session": await digest(token) },
  });
});

export const moderation = new Hono<App>();
moderation.use("*", async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  await next();
});
moderation.get("/", async c => c.json(await service(c).reviews(cursor.optional().parse(c.req.query("after")) ?? 0)));
moderation.post("/:id", async c => {
  const { action } = socialAdminRoutes.resolveReport.body.parse(await body(c));
  return c.json(await unwrap(service(c).review(cursor.parse(c.req.param("id")), action === "suspend")));
});
moderation.post("/users/:id/restore", async c => c.json(await unwrap(service(c).restore(peer(c)))));
