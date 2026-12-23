/// <reference types="vite/client" />
import { env } from "cloudflare:workers";
import { createExecutionContext, runInDurableObject } from "cloudflare:test";
import { expect, it } from "vitest";
import { digest, randomKey } from "../src/auth";
import { directoryStub, duelStub } from "../src/env";
import game from "../src/index";
import review, { type ReviewEnv } from "../src/review";
import { Player } from "./client";
import testFlightConfig from "../wrangler.review.jsonc?raw";
import playConfig from "../wrangler.play-review.jsonc?raw";

const apple = "https://whoswiser-review.eagerpatch.workers.dev";
const play = "https://whoswiser-play-review.eagerpatch.workers.dev";
const vera = randomKey(), leo = randomKey(), playVera = randomKey(), playLeo = randomKey();
const appleSecret = randomKey(), playSecret = randomKey();
const worker = async (origin = apple): Promise<ReviewEnv> => ({
  ...env,
  ACCOUNTS: origin === play ? env.PLAY_REVIEW_ACCOUNTS : env.REVIEW_ACCOUNTS,
  AUTH_SECRET: origin === play ? playSecret : appleSecret,
  REVIEW_ORIGIN: origin,
  REVIEW_LOGIN_LIMITER: { limit: async () => ({ success: true }) },
  REVIEW_VERA_DIGEST: await digest(origin === play ? playVera : vera),
  REVIEW_LEO_DIGEST: await digest(origin === play ? playLeo : leo),
});
type Account = { user: { id: string; provider: string }; token: string };
async function call(path: string, token?: string, body?: unknown, bindings?: ReviewEnv, base = bindings?.REVIEW_ORIGIN ?? apple, origin?: string) {
  return review.fetch(new Request(base + "/api/" + path, {
    method: body === undefined ? "GET" : "POST", body: JSON.stringify(body),
    headers: {
      "Content-Type": "application/json", "CF-Connecting-IP": "192.0.2.1",
      ...(token && { Authorization: "Bearer " + token }), ...(origin !== undefined && { Origin: origin }),
    },
  }), bindings ?? await worker(), createExecutionContext());
}
async function login(username: string, password: string, bindings?: ReviewEnv) {
  const response = await call("review/login", undefined, {username, password}, bindings);
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toContain("no-store");
  return response.json<Account>();
}

it("keeps every Durable Object and login limiter local to a distinct review Worker", () => {
  const ios = JSON.parse(testFlightConfig), android = JSON.parse(playConfig);
  for (const [config, origin] of [[ios, apple], [android, play]]) {
    expect(config.main).toBe("src/review.ts");
    expect(config.vars).toEqual({ REVIEW_ORIGIN: origin });
    expect("https://" + config.name + ".eagerpatch.workers.dev").toBe(origin);
    expect(config.routes).toBeUndefined();
    expect(config.preview_urls).toBe(false);
    expect(config.assets.run_worker_first).toBe(true);
    expect(config.secrets.required).toEqual(["AUTH_SECRET", "REVIEW_VERA_DIGEST", "REVIEW_LEO_DIGEST"]);
    expect(config.ratelimits).toMatchObject([{ name: "REVIEW_LOGIN_LIMITER", namespace_id: expect.any(String) }]);
    expect(config.durable_objects.bindings).toContainEqual({ name: "ACCOUNTS", class_name: "ReviewAccountDO" });
    for (const binding of config.durable_objects.bindings) {
      expect(binding.script_name).toBeUndefined();
    }
  }
  expect(ios.durable_objects).toEqual(android.durable_objects);
  expect(ios.ratelimits[0].namespace_id).not.toBe(android.ratelimits[0].namespace_id);
});

it("keeps reviewer accounts off the production app and rejects other credentials", async () => {
  expect((await call("languages")).status).toBe(200);
  const credentials = { username: "vera", password: vera };
  const path = "review/login";
  expect((await call(path, undefined, credentials, env)).status).toBe(404);
  expect((await call(path, undefined, credentials, { ...env, REVIEW_ORIGIN: apple })).status).toBe(503);
  expect((await call(path, undefined, credentials, await worker(), "https://whoswiser.com")).status).toBe(404);
  expect((await call(path, undefined, { ...credentials, password: leo })).status).toBe(401);
  expect((await call(path, undefined, { ...credentials, username: "other" })).status).toBe(401);
  expect((await call(path, undefined, { ...credentials, provider: "google" })).status).toBe(400);
  expect((await call(path, undefined, { ...credentials, password: "A".repeat(1600) })).status).toBe(400);
  expect((await game.fetch(new Request("https://whoswiser.com/api/review/login", {
    method: "POST", body: JSON.stringify(credentials)
  }), env)).ok).toBe(false);
  const a = await login("vera", vera);
  expect(a.user.provider).toBe("review");
  expect((await call("profile", a.token, { name: "Sam" })).status).toBe(404);
  expect(a.token).toMatch(/^review\.ww\.[\w-]{43}$/);
  for (const token of [a.token, a.token.slice("review.".length)]) {
    expect((await game.fetch(new Request("https://whoswiser.com/api/me", {
      headers: { Authorization: "Bearer " + token }
    }), env)).status).toBe(401);
  }
  for (const endpoint of ["admin/questions", "users", "auth/start", "auth/test-account"]) {
    expect((await call(endpoint, a.token, {})).status).toBe(404);
  }
  expect((await call("me", a.token.slice(7))).status).toBe(401);
});

it("pins each review deployment to its own HTTPS origin and requires its login limiter", async () => {
  for (const [own, other] of [[apple, play], [play, apple]] as const) {
    const bindings = await worker(own);
    expect((await call("languages", undefined, undefined, bindings, own, own)).status).toBe(200);
    for (const invalid of [other, "https://whoswiser.com", "http://localhost", own + ".example.org", own + ":8888", own.replace("https:", "http:")]) {
      expect((await call("languages", undefined, undefined, bindings, invalid)).status).toBe(404);
      expect((await call("languages", undefined, undefined, bindings, own, invalid)).status).toBe(404);
    }
    expect((await call("languages", undefined, undefined, bindings, own, "null")).status).toBe(404);
    const credentials = { username: "vera", password: own === play ? playVera : vera };
    const blocked = { limit: async () => ({ success: false }) };
    expect((await call("review/login", undefined, credentials, { ...bindings, REVIEW_LOGIN_LIMITER: undefined })).status).toBe(503);
    expect((await call("review/login", undefined, credentials, { ...bindings, REVIEW_LOGIN_LIMITER: blocked })).status).toBe(429);
  }
  expect((await call("languages", undefined, undefined, await worker("https://whoswiser.com"))).status).toBe(404);
});

it("isolates Play, TestFlight and live credentials, identities and sessions", async () => {
  const ios = await worker(apple), android = await worker(play);
  const live = await Player.signUp("Production");
  const a = await login("vera", vera, ios), b = await login("vera", playVera, android);
  const aLeo = await login("leo", leo, ios), bLeo = await login("leo", playLeo, android);
  expect(new Set([a.user.id, b.user.id, aLeo.user.id, bLeo.user.id]).size).toBe(4);
  for (const [bindings, own, friend, other, wrongPassword] of [
    [ios, a, aLeo, b, playVera], [android, b, bLeo, a, vera],
  ] as const) {
    expect((await call("review/login", undefined, { username: "vera", password: wrongPassword }, bindings)).status).toBe(401);
    expect((await call("me", other.token, undefined, bindings)).status).toBe(401);
    expect((await call("auth/logout", other.token, {}, bindings)).status).toBe(401);
    for (const token of [live.session.token, "review." + live.session.token]) {
      expect((await call("me", token, undefined, bindings)).status).toBe(401);
    }
    for (const token of [own.token, own.token.slice("review.".length)]) {
      expect((await game.fetch(new Request("https://whoswiser.com/api/me", {
        headers: { Authorization: "Bearer " + token }
      }), env)).status).toBe(401);
    }
    const friends = await call("friends", own.token, undefined, bindings);
    expect(await friends.json()).toMatchObject({ people: [{ id: friend.user.id, relation: "friend" }] });
  }
  expect((await call("me", a.token, undefined, ios)).status).toBe(200);
  expect((await call("me", b.token, undefined, android)).status).toBe(200);
}, 20000);

it("seeds two separate demo players once, allows a real duel and preserves blocks and logout", async () => {
  const [a, b] = await Promise.all([login("vera", vera), login("leo", leo)]);
  expect(a.user.id).not.toBe(b.user.id);
  const t = "friends/" + b.user.id;
  const list = await (await call("friends", a.token)).json<{ people: unknown[] }>();
  expect(list.people).toMatchObject([{id: b.user.id, relation:"friend"}]);
  const chat = await (await call(t+"/messages", a.token)).json<{ messages: {duelCode?:string}[] }>();
  expect(chat.messages).toHaveLength(2);
  const invite = chat.messages.at(-1)?.duelCode;
  expect(invite).toBeTruthy();
  // The local harness shares a DUEL namespace between deployments. Wire this
  // instance to the same account namespace as its isolated review router.
  const duel = await directoryStub(env).lookup(invite!);
  await runInDurableObject(duelStub(env, duel!), instance => {
    Object.assign(instance, { env: { ...env, ACCOUNTS: env.REVIEW_ACCOUNTS } });
  });
  expect(await (await call("invites/" + invite + "/join", a.token, {})).json()).toMatchObject({
    status: "active", players: [{ id: b.user.id }, { id: a.user.id }],
  });
  expect(await (await call("duels/" + duel, b.token)).json()).toMatchObject({ action: "pick" });
  expect((await call(t + "/action", a.token, {action:"block"})).status).toBe(200);
  expect((await call("auth/logout", a.token, {})).ok).toBe(true);
  expect((await call("me", a.token)).status).toBe(401);
  const next = await login("vera", vera);
  expect(next.user.id).toBe(a.user.id);
  expect(await (await call("friends", next.token)).json()).toMatchObject({people:[{relation:"blocked"}]});
  expect((await call("auth/delete", next.token, {})).ok).toBe(true);
  expect((await call("me", next.token)).status).toBe(401);
  const fresh = await login("vera", vera);
  expect(fresh.user.id).not.toBe(a.user.id);
  expect(await (await call("friends", fresh.token)).json()).toMatchObject({people:[{relation:"friend"}]});
}, 20000);
