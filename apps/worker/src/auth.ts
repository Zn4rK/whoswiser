/** Stateless guest tokens: `<userId>.<HMAC-SHA256(userId)>`. No session storage needed. */
const encoder = new TextEncoder();

async function signature(userId: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(userId)));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const signToken = async (userId: string, secret: string) => `${userId}.${await signature(userId, secret)}`;

/** Returns the user id, or null when the token is missing or forged. */
export async function verifyToken(token: string | undefined | null, secret: string): Promise<string | null> {
  if (!token || !/^[a-f0-9-]{36}\.[a-zA-Z0-9_-]{43}$/.test(token)) return null;
  const [userId, given] = token.split(".");
  if (!userId || !given) return null;
  const expected = await signature(userId, secret);
  if (given.length !== expected.length) return null;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0 ? userId : null;
}
