import { Hono, type Context } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { AuthStartSchema, AuthFinishSchema, FlowKey, GameError, ProviderSchema, SITE_ORIGIN } from "@whoswiser/shared";
import { authenticate, randomKey, digest } from "./auth";
import { accountStub, type Env } from "./env";
import { authorizationUrl, providers, redeem } from "./oidc";

type Bindings = { Bindings: Env };
export const identity = new Hono<Bindings>();
const bearer = (c: Context<Bindings>) => c.req.header("Authorization")?.replace(/^Bearer /, "");
const browserCookie = "__Host-ww-auth";

identity.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  c.header("Referrer-Policy", "no-referrer");
  c.header("X-Content-Type-Options", "nosniff");
  await next();
});

identity.get("/providers", c => c.json(providers(c.env)));

identity.post("/start", async c => {
  const { intent, provider, challenge } = AuthStartSchema.parse(await c.req.json());
  if (!providers(c.env)[provider]) throw new GameError("auth_unavailable");
  const viewer = await authenticate(bearer(c), c.env);
  if (intent === "link" && (!viewer || viewer.provider)) throw new GameError("auth_failed");
  if (intent !== "link" && bearer(c)) throw new GameError("auth_failed");
  const { state, launch } = await accountStub(c.env).begin({
    provider, intent, challenge, nonce: randomKey(), pkce: randomKey(), guest: viewer?.id,
  });
  return c.json({ state, url: SITE_ORIGIN + "/api/auth/open?" + new URLSearchParams({ state, launch }) });
});

// Only the fixed HTTPS origin may set the flow cookie or receive provider codes.
identity.get("/open", async c => {
  const state = FlowKey.parse(c.req.query("state"));
  const launch = FlowKey.parse(c.req.query("launch"));
  if (new URL(c.req.url).origin !== SITE_ORIGIN) throw new GameError("auth_failed");
  const browser = randomKey();
  const flow = await accountStub(c.env).open(state, launch, await digest(browser));
  if (!flow) throw new GameError("auth_failed");
  // Apple posts its reply cross-site. The cookie contains a browser proof, never a game session.
  setCookie(c, browserCookie, browser, { httpOnly: true, secure: true, sameSite: "None", path: "/", maxAge: 600 });
  return c.redirect(await authorizationUrl(c.env, state, flow));
});

identity.on(["GET", "POST"], "/callback/:provider", async c => {
  const provider = ProviderSchema.parse(c.req.param("provider"));
  if (new URL(c.req.url).origin !== SITE_ORIGIN || (provider === "apple") !== (c.req.method === "POST")) throw new GameError("auth_failed");
  const data = c.req.method === "POST" ? new URLSearchParams(await c.req.text()) : new URL(c.req.url).searchParams;
  const state = FlowKey.parse(data.get("state"));
  const cookie = getCookie(c, browserCookie);
  if (!cookie) throw new GameError("auth_failed");
  const account = accountStub(c.env);
  const flow = await account.take(state, await digest(cookie), provider);
  if (!flow) throw new GameError("auth_failed");
  setCookie(c, browserCookie, "", { httpOnly: true, secure: true, sameSite: "None", path: "/", maxAge: 0 });
  const result = new URLSearchParams({ state });
  const code = data.get("code");
  if (!code || data.has("error")) {
    result.set("error", data.get("error") === "access_denied" || data.get("error") === "user_cancelled_authorize" ? "cancelled" : "failed");
  } else {
    try {
      const grant = await redeem(c.env, flow, code);
      result.set("code", await account.ready(state, flow, grant));
    } catch {
      // Provider replies, credentials and one-time codes must not reach logs.
      result.set("error", "failed");
    }
  }
  const redirect = flow.intent === "delete" ? SITE_ORIGIN + "/account/delete#" : "whoswiser://auth?";
  return c.redirect(redirect + result, 303);
});

identity.post("/finish", async c => {
  const { state, code, name, verifier } = AuthFinishSchema.parse(await c.req.json());
  const viewer = await authenticate(bearer(c), c.env);
  if (bearer(c) && (!viewer || viewer.provider)) throw new GameError("auth_failed");
  const result = await accountStub(c.env).finish(state, await digest(code), await digest(verifier), viewer?.id ?? null, name);
  if (result.error) throw new GameError(result.error);
  return c.json(result);
});

identity.post("/logout", async c => {
  const token = bearer(c);
  const viewer = await authenticate(token, c.env);
  if (!viewer || !token) throw new GameError("unauthorized");
  if (!viewer.provider) throw new GameError("account_required");
  await accountStub(c.env).logout(viewer, await digest(token));
  return c.json({ ok: true });
});

identity.post("/delete", async c => {
  const viewer = await authenticate(bearer(c), c.env);
  if (!viewer) throw new GameError("unauthorized");
  await accountStub(c.env).remove(viewer);
  return c.json({ ok: true });
});
