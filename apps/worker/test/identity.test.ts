import { env } from "cloudflare:workers";
import { runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { exportJWK, exportPKCS8, generateKeyPair, SignJWT } from "jose";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { SITE_ORIGIN, type Provider, type Session } from "@whoswiser/shared";
import { digest, randomKey } from "../src/auth";
import { accountStub, type Env, userStub } from "../src/env";
import app from "../src/index";
import { Player } from "./client";

let keys: Awaited<ReturnType<typeof generateKeyPair>>;
let config: Env;
beforeAll(async () => {
  keys = await generateKeyPair("RS256");
  const apple = await generateKeyPair("ES256", { extractable: true });
  config = { ...env, GOOGLE_CLIENT_ID: "test-google", GOOGLE_CLIENT_SECRET: "test-secret", APPLE_SERVICE_ID: "test-apple",
    APPLE_PRIVATE_KEY: await exportPKCS8(apple.privateKey), APPLE_TEAM_ID: "testing", APPLE_KEY_ID: "test-key" };
});
afterEach(() => vi.unstubAllGlobals());

async function request(path: string, body?: unknown, token?: string, bindings = config) {
  return app.fetch(new Request(SITE_ORIGIN + "/api/" + path, {
    method: body ? "POST" : "GET",
    headers: token ? { Authorization: "Bearer " + token } : {},
    body: body === undefined ? undefined : JSON.stringify(body),
  }), bindings);
}

async function begin(provider: Provider, guest?: Player, deleting = false) {
  const verifier = randomKey();
  const response = await request("auth/start", {
    provider, challenge: await digest(verifier), intent: deleting ? "delete" : guest ? "link" : "signIn",
  }, guest?.session.token);
  const { url, state } = await response.json<{url:string;state:string}>();
  expect(url).toMatch(/^https:\/\/whoswiser\.com\/api\/auth\/open\?/);
  const open = await app.fetch(new Request(url), config);
  expect((await app.fetch(new Request(url), config)).status).toBe(400);
  const cookie = open.headers.get("set-cookie")!.split(";")[0]!;
  const destination = new URL(open.headers.get("location")!);
  expect(destination.searchParams.get("state")).toBe(state);
  expect(destination.searchParams.get("redirect_uri")).toBe(SITE_ORIGIN + "/api/auth/callback/" + provider);
  const callback = async (browser = cookie, error?: string) => {
    const params = new URLSearchParams(error ? { state, error } : { state, code: "provider-code" });
    const url = destination.searchParams.get("redirect_uri")!;
    return app.fetch(new Request(provider === "google" ? url + "?" + params : url, {
      method: provider === "google" ? "GET" : "POST", headers: { Cookie: browser },
      body: provider === "google" ? undefined : params,
    }), config);
  };
  return { callback, destination, state, verifier };
}

// Use real local signatures and the production Hono router. Only provider HTTPS is simulated.
async function authorize(provider: Provider, subject: string, guest?: Player, bad?: "issuer"|"audience"|"nonce"|"expiry", deleting = false) {
  const { destination, callback, state, verifier } = await begin(provider, guest, deleting);
  const host = provider === "apple" ? "https://appleid.apple.com" : "https://accounts.google.com";
  expect(destination.origin).toBe(host);
  const signer = new SignJWT({ nonce: bad === "nonce" ? "different" : destination.searchParams.get("nonce") })
    .setProtectedHeader({ alg: "RS256", kid: "local" }).setIssuedAt().setExpirationTime(bad === "expiry" ? 1 : "5m")
    .setSubject(subject).setIssuer(bad === "issuer" ? "test.invalid" : host)
    .setAudience(bad === "audience" ? "different" : "test-" + provider);
  const jwt = await signer.sign(keys.privateKey);
  const exchanges: Request[] = [];
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    if (String(input).endsWith("/token")) {
      // Exercise workerd's real Request implementation even with provider HTTPS mocked.
      exchanges.push(new Request(input, init));
      return Response.json({ id_token: jwt, refresh_token: "do-not-store-plaintext" });
    }
    return Response.json({ keys: [{ ...await exportJWK(keys.publicKey), alg: "RS256", kid: "local" }] });
  });
  const result = await callback();
  expect(result.status).toBe(303);
  expect(exchanges).toHaveLength(1);
  const exchange = exchanges[0]!;
  expect(exchange.redirect).toBe("manual");
  expect(exchange.headers.get("content-type")).toMatch(/^application\/x-www-form-urlencoded/);
  const form = new URLSearchParams(await exchange.text());
  expect(form.get("code")).toBe("provider-code");
  if (provider === "google") expect(await digest(form.get("code_verifier")!)).toEqual(destination.searchParams.get("code_challenge"));
  const redirect = result.headers.get("location")!;
  expect(redirect.startsWith(deleting ? SITE_ORIGIN + "/account/delete#" : "whoswiser://auth?")).toBe(true);
  expect(redirect).not.toContain("provider-code");
  expect(redirect).not.toContain(verifier);
  expect((await callback()).status).toBe(400);
  const params = new URLSearchParams(redirect.split(deleting ? "#" : "?")[1]);
  expect(params.get("state")).toBe(state);
  expect(params.get("error")).toBe(bad ? "failed" : null);
  const code = params.get("code");
  return (name?: string, proof = verifier, token = guest?.session.token) =>
    request("auth/finish", { state, code, verifier: proof, name }, token);
}

it.each(["google", "apple"] as const)("rejects a redirect from the %s token endpoint", async provider => {
  const { callback } = await begin(provider);
  const exchange = vi.fn(async () => Response.redirect("https://example.invalid/", 307));
  vi.stubGlobal("fetch", exchange);
  const result = await callback();
  expect(exchange).toHaveBeenCalledOnce();
  expect(result.headers.get("location")).toMatch(/^whoswiser:\/\/auth\?state=[\w-]+&error=failed$/);
});

it("gates every duel operation, including invite acceptance, while guests can play other modes", async () => {
  const guest = await Player.guest("Gäst");
  expect((await guest.raw("POST", "/auth/logout")).status).toBe(403);
  expect((await guest.raw("GET", "/pool")).status).toBe(200);
  expect((await guest.raw("POST", "/rooms", {play:true})).status).toBe(200);
  for (const [method, path] of [["POST","/duels"], ["POST","/invites/ABCDE/join"], ["GET","/duels/123"],
    ["GET","/duels/123/ws"], ["POST","/duels/123/rematch"], ["POST","/duels/123/category"],
    ["POST","/duels/123/reveal"], ["POST","/duels/123/answer"]]) {
    const response = await guest.raw(method!, path!);
    expect(response.status, path).toBe(403);
    expect(await response.json()).toMatchObject({ error: { code: "account_required" } });
  }
  expect((await request("auth/test-account", {}, guest.session.token)).status).toBe(404);
  expect(await (await request("auth/providers", undefined, undefined, env)).json()).toEqual({apple:false, google:false});
  expect((await request("auth/start", {provider:"google", intent:"signIn", challenge:randomKey()}, undefined, env)).status).toBe(503);
});

it("links a guest, preserves their name and progress and revokes old access on all endpoints", async () => {
  const guest = await Player.guest("Kim");
  await userStub(env, guest.id).addSeen(["one"]);
  const finish = await authorize("google", "kim", guest);
  expect((await finish(undefined, randomKey())).status).toBe(400);
  const linked = await (await finish()).json<Session>();
  expect(linked.user).toEqual({ id: guest.id, name: "Kim", provider: "google" });
  expect((await guest.raw("GET", "/me")).status).toBe(401);
  expect((await finish()).status).toBe(400);
  const next = await (await (await authorize("google", "kim"))()).json<Session>();
  expect(next.user.id).toBe(guest.id);
  expect(next.token).not.toBe(linked.token);
  expect(await userStub(env, next.user.id).seen()).toEqual(["one"]);
  expect((await request("duels", {}, next.token)).status).toBe(200);
  const other = await Player.guest("Bo");
  expect((await (await authorize("google", "kim", other))()).status).toBe(409);
  expect((await other.raw("GET", "/me")).status).toBe(200);
  expect((await request("auth/logout", {}, linked.token)).status).toBe(200);
  expect((await request("me", undefined, linked.token)).status).toBe(401);
  expect((await request("me", undefined, next.token)).status).toBe(200);
  expect((await request("auth/delete", {}, next.token)).status).toBe(200);
  expect((await request("me", undefined, next.token)).status).toBe(401);
  expect((await guest.raw("GET", "/me")).status).toBe(401);
  expect(await userStub(env, next.user.id).profile()).toBeNull();
});

it.each(["apple", "google"] as const)("keeps the edited name when signing in again with %s", async provider => {
  const first = await (await (await authorize(provider, "rename"))("Lou")).json<Session>();
  const expected = { ...first.user, name: "Liv" };
  expect(await (await request("profile", { name: "Liv" }, first.token)).json()).toEqual(expected);
  const again = await (await (await authorize(provider, "rename"))()).json<Session>();
  expect(again.user).toEqual(expected);
  expect(await (await request("me", undefined, first.token)).json()).toEqual(expected);
});

it("requires a nickname only once, namespaces provider subjects and uses a separate delete confirmation", async () => {
  const first = await authorize("apple", "shared");
  expect(await (await first()).json()).toEqual({ nameRequired: true });
  const a = await (await first("Anna")).json<Session>();
  expect(a.user.provider).toBe("apple");
  expect((await first("Again")).status).toBe(400);
  await runInDurableObject(accountStub(env), (_, ctx) => {
    const saved = ctx.storage.sql.exec("SELECT * FROM accounts").toArray();
    expect(JSON.stringify(saved)).not.toContain("do-not-store-plaintext");
    expect(saved[0]?.revocation).toBeTruthy();
  });
  const b = await (await (await authorize("google", "shared"))("Bob")).json<Session>();
  expect(a.user.id).not.toBe(b.user.id);
  const deletion = await authorize("google", "shared", undefined, undefined, true);
  expect((await request("me", undefined, b.token)).status).toBe(200);
  expect(await (await deletion()).json()).toEqual({ok:true});
  expect((await request("me", undefined, b.token)).status).toBe(401);
  expect((await request("me", undefined, a.token)).status).toBe(200);
});

it("rejects a callback from another browser and allows cancellation", async () => {
  const { callback } = await begin("google");
  expect((await callback("")).status).toBe(400);
  expect((await callback(undefined, "access_denied")).headers.get("location")).toContain("error=cancelled");
});

it("uses the latest Apple grant for deletion and retries failed revocation without blocking the queue", async () => {
  const session = await (await (await authorize("apple", "remove"))("Kim")).json<Session>();
  const accounts = accountStub(env);
  await runInDurableObject(accounts, (_, ctx) => {
    ctx.storage.sql.exec("UPDATE accounts SET revocation=NULL WHERE id=?", session.user.id);
  });
  const deletion = await authorize("apple", "remove", undefined, undefined, true);
  expect((await deletion()).status).toBe(200);
  expect((await request("me", undefined, session.token)).status).toBe(401);
  await runInDurableObject(accounts, (_, ctx) => {
    const queued = ctx.storage.sql.exec("SELECT revocation FROM removals WHERE id=?", session.user.id).one();
    expect(queued.revocation).toBeTruthy();
    expect(queued.revocation).not.toContain("do-not-store-plaintext");
  });
  // The actual Durable Object has no Apple keys in the test environment.
  await runDurableObjectAlarm(accounts);
  const guest = await Player.guest("Tim");
  expect((await guest.raw("POST", "/auth/delete")).status).toBe(200);
  await runDurableObjectAlarm(accounts);
  await runInDurableObject(accounts, (_, ctx) => {
    const rows = ctx.storage.sql.exec("SELECT id, failures, retry_at FROM removals").toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({id: session.user.id, failures: 1});
    expect(rows[0]?.retry_at).toBeGreaterThan(Date.now());
  });
});
it.each(["issuer","audience","nonce","expiry"] as const)("rejects an incorrect %s", async bad => {
  await authorize("google", "bad", undefined, bad);
});
