import { CompactEncrypt, SignJWT, compactDecrypt, createRemoteJWKSet, importPKCS8, jwtVerify } from "jose";
import { GameError, SITE_ORIGIN, type Provider } from "@whoswiser/shared";
import type { Grant, Login } from "./account-do";
import type { Env } from "./env";
import { digest } from "./auth";

const issuer = { google: "https://accounts.google.com", apple: "https://appleid.apple.com" };
const signingKeys = {
  google: createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs")),
  apple: createRemoteJWKSet(new URL(issuer.apple + "/auth/keys")),
};
const tokenEndpoint = { google: "https://oauth2.googleapis.com/token", apple: issuer.apple + "/auth/token" };
const callback = (provider: Provider) => SITE_ORIGIN + "/api/auth/callback/" + provider;
const encoder = new TextEncoder();
const wrapKey = async (env: Env) => new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode("apple-revocation:v1:" + env.AUTH_SECRET)));

export function providers(env: Env) {
  return {
    google: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    apple: !!(env.APPLE_SERVICE_ID && env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY),
  };
}
function clientId(provider: Provider, env: Env) {
  if (!providers(env)[provider]) throw new GameError("auth_unavailable");
  return provider === "apple" ? env.APPLE_SERVICE_ID! : env.GOOGLE_CLIENT_ID!;
}

async function secret(provider: Provider, env: Env) {
  if (provider === "google") return env.GOOGLE_CLIENT_SECRET!;
  const key = await importPKCS8(env.APPLE_PRIVATE_KEY!.replaceAll("\\n", "\n"), "ES256");
  return new SignJWT({}).setProtectedHeader({ alg: "ES256", kid: env.APPLE_KEY_ID! })
    .setIssuer(env.APPLE_TEAM_ID!).setAudience(issuer.apple).setSubject(env.APPLE_SERVICE_ID!)
    .setIssuedAt().setExpirationTime("5m").sign(key);
}

export async function authorizationUrl(env: Env, state: string, login: Login) {
  const { provider, nonce, pkce } = login;
  const url = new URL(provider === "google" ? issuer.google + "/o/oauth2/v2/auth" : issuer.apple + "/auth/authorize");
  url.search = new URLSearchParams({
    response_type: "code", client_id: clientId(provider, env), redirect_uri: callback(provider), state, nonce,
    ...provider === "apple" ? { response_mode: "form_post" } : {
      scope: "openid", prompt: "select_account", code_challenge_method: "S256", code_challenge: await digest(pkce),
    },
  }).toString();
  return url.href;
}

export async function redeem(env: Env, login: Login, code: string): Promise<Grant> {
  const { provider } = login;
  const audience = clientId(provider, env);
  // This Worker's compatibility date predates redirect: "error". Never forward
  // credentials to a redirect target. The ok check below rejects all 3xx replies.
  const response = await fetch(tokenEndpoint[provider], {
    method: "POST", redirect: "manual", signal: AbortSignal.timeout(9000),
    body: new URLSearchParams({
      code, client_id: audience, client_secret: await secret(provider, env),
      grant_type: "authorization_code", redirect_uri: callback(provider),
      ...provider === "google" ? { code_verifier: login.pkce } : {},
    }),
  });
  if (!response.ok) throw new GameError("auth_failed");
  const { id_token, refresh_token } = await response.json<{ id_token: string; refresh_token?: string }>();
  const { payload } = await jwtVerify(id_token, signingKeys[provider], {
    issuer: provider === "google" ? [issuer.google, "accounts.google.com"] : issuer.apple, audience,
    algorithms: ["RS256"], requiredClaims: ["sub", "exp", "iat", "nonce"], maxTokenAge: "10m", clockTolerance: 10,
  });
  if (payload.nonce !== login.nonce || !payload.sub || (payload.azp && payload.azp !== audience))
    throw new GameError("auth_failed");
  // No email or name scopes. Subject identifiers are always namespaced by provider.
  const grant: Grant = { subject: await digest(provider + ":" + payload.sub) };
  if (provider === "apple" && refresh_token) {
    grant.revocation = await new CompactEncrypt(encoder.encode(refresh_token))
      .setProtectedHeader({ alg: "dir", enc: "A256GCM" }).encrypt(await wrapKey(env));
  }
  return grant;
}

export async function revokeApple(env: Env, encrypted: string) {
  const { plaintext } = await compactDecrypt(encrypted, await wrapKey(env), { keyManagementAlgorithms: ["dir"], contentEncryptionAlgorithms: ["A256GCM"] });
  const result = await fetch(issuer.apple + "/auth/revoke", {
    method: "POST", redirect: "manual", signal: AbortSignal.timeout(7000),
    body: new URLSearchParams({
      client_id: clientId("apple", env), client_secret: await secret("apple", env),
      token: new TextDecoder().decode(plaintext), token_type_hint: "refresh_token",
    }),
  });
  if (!result.ok) throw new GameError("auth_unavailable");
}
