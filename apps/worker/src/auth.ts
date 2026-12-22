import { base64url } from "jose";
import { accountStub, type Env } from "./env";
import type { Provider } from "@whoswiser/shared";

// Only the isolated review Worker can issue a review session. Production OAuth
// inputs and the identity provider enum deliberately remain Apple/Google only.
export type Viewer = { id: string; provider?: Provider | "review" };
export const randomKey = () => base64url.encode(crypto.getRandomValues(new Uint8Array(32)));
export async function digest(value: string) {
  return base64url.encode(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))));
}

/** Stateless guest tokens: `<userId>.<HMAC-SHA256(userId)>`. No session storage needed. */
const encoder = new TextEncoder();

async function signature(userId: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(userId)));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const signToken = async (userId: string, secret: string) => `${userId}.${await signature(userId, secret)}`;

/** Returns the user id, or null when the token is missing or forged. */
async function guestId(token: string | undefined | null, secret: string): Promise<string | null> {
  if (!token || !/^[a-f0-9-]{36}\.[a-zA-Z0-9_-]{43}$/.test(token)) return null;
  const [userId, given] = token.split(".");
  if (!userId || !given) return null;
  const expected = await signature(userId, secret);
  if (given.length !== expected.length) return null;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0 ? userId : null;
}

/** Linked identities never accept their old guest token, even after account deletion. */
export async function authenticate(token: string | undefined, env: Env): Promise<Viewer | null> {
  if (!token) return null;
  if (/^ww\.[\w-]{43}$/.test(token)) return accountStub(env).session(await digest(token));
  const id = await guestId(token, env.AUTH_SECRET);
  return id && await accountStub(env).canUseGuest(id) ? { id } : null;
}

export async function verifyToken(token: string | undefined, env: Env) {
  return (await authenticate(token, env))?.id ?? null;
}
