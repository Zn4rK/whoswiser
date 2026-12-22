import { env } from "cloudflare:workers";
import { createExecutionContext } from "cloudflare:test";
import { expect, it } from "vitest";
import { digest, randomKey } from "../src/auth";
import game from "../src/index";
import review, { type ReviewEnv } from "../src/review";

const vera = randomKey(), leo = randomKey();
const worker = async (): Promise<ReviewEnv> => ({
  ...env,
  ACCOUNTS: (env as unknown as {REVIEW_ACCOUNTS: ReviewEnv["ACCOUNTS"]}).REVIEW_ACCOUNTS,
  REVIEW_VERA_DIGEST: await digest(vera), REVIEW_LEO_DIGEST: await digest(leo)
});
type Account = { user: { id: string; provider: string }; token: string };
async function call(path: string, token?: string, body?: unknown, bindings?: ReviewEnv, base = "http://test") {
  return review.fetch(new Request(base + "/api/" + path, {
    method: body === undefined ? "GET" : "POST", body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }) },
  }), bindings ?? await worker(), createExecutionContext());
}
async function login(username: string, password: string) {
  const response = await call("review/login", undefined, {username, password});
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toContain("no-store");
  return response.json<Account>();
}

it("keeps reviewer accounts off the production app and rejects other credentials", async () => {
  expect((await call("languages")).status).toBe(200);
  const credentials = { username: "vera", password: vera };
  const path = "review/login";
  expect((await call(path, undefined, credentials, env)).status).toBe(503);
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
  expect((await call("invites/" + invite + "/join", a.token, {})).status).toBe(200);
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
