// Separate entry point and Durable Object namespaces. Never import this from index.ts.
import { z } from "zod";
import { authenticate, digest } from "./auth";
import type { Env } from "./env";
import game from "./index";
import { ReviewAccountDO } from "./review-account-do";

export { ReviewAccountDO };
export { DirectoryDO, DuelDO, LadderDO, RoomDO, SetDO, SocialDO, StatsDO, UserDO } from "./index";

export type ReviewEnv = Omit<Env, "ACCOUNTS"> & {
  ACCOUNTS: Env["ACCOUNTS"] | DurableObjectNamespace<ReviewAccountDO>;
  ASSETS?: Fetcher;
  REVIEW_ORIGIN?: string;
  REVIEW_VERA_DIGEST?: string;
  REVIEW_LEO_DIGEST?: string;
  REVIEW_LOGIN_LIMITER?: RateLimit;
};

const reviewOrigins = new Set([
  "https://whoswiser-review.eagerpatch.workers.dev",
  "https://whoswiser-play-review.eagerpatch.workers.dev",
]);
const credentials = z.strictObject({ username: z.string(), password: z.string() });
const encodedDigest = /^[\w-]{43}$/;
const bearer = /^Bearer review\.(ww\.[\w-]{43})$/;
const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
const failure = (status: number, code: string) => Response.json({ error: { code, message: code } }, { status, headers });
const unavailable = () => failure(503, "auth_unavailable");
const unauthorized = () => failure(401, "unauthorized");
const missing = () => failure(404, "not_found");

// Bound chunked requests as well as requests with Content-Length.
async function loginBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return;
  const bytes = new Uint8Array(1024);
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (length + value.byteLength > bytes.length) {
        await reader.cancel();
        return;
      }
      bytes.set(value, length);
      length += value.byteLength;
    }
    const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes.subarray(0, length));
    return credentials.safeParse(JSON.parse(text)).data;
  } catch {
    return;
  }
}

async function login(request: Request, env: ReviewEnv) {
  const ip = request.headers.get("CF-Connecting-IP");
  if (!ip || !env.REVIEW_LOGIN_LIMITER) return unavailable();
  const { success } = await env.REVIEW_LOGIN_LIMITER.limit({ key: ip });
  if (!success) return failure(429, "rate_limited");
  const data = await loginBody(request);
  if (!data) return failure(400, "bad_request");
  const { username, password } = data;
  // Only pre-provisioned, randomly generated passwords. Never log the body or a digest.
  const expected = username === "leo" ? env.REVIEW_LEO_DIGEST : env.REVIEW_VERA_DIGEST;
  const encoder = new TextEncoder();
  const valid = crypto.subtle.timingSafeEqual(encoder.encode(await digest(password)), encoder.encode(expected));
  if (!valid || password.length < 16 || (username !== "vera" && username !== "leo")) {
    return failure(401, "auth_failed");
  }
  const accounts = (env.ACCOUNTS as DurableObjectNamespace<ReviewAccountDO>).getByName("identity");
  const { user, token } = await accounts.reviewSession(username);
  if (user.provider !== "review" || !/^ww\.[\w-]{43}$/.test(token)) return unavailable();
  return Response.json({ user, token: "review." + token }, { headers });
}

function publicRoom(request: Request, url: URL) {
  if (request.method === "GET") {
    return /^\/api\/rooms\/[A-Za-z2-9]{6}(?:\/ws)?$/.test(url.pathname) &&
      url.searchParams.get("role") !== "host";
  }
  return request.method === "POST" && /^\/api\/rooms\/[A-Za-z2-9]{6}\/(?:join|leave|vote|answer|pin)$/.test(url.pathname);
}

export default {
  async fetch(request: Request, env: ReviewEnv, ctx: ExecutionContext) {
    const url = new URL(request.url);
    // Native requests omit Origin. Browser requests must stay in the same store's sandbox.
    const origin = request.headers.get("Origin");
    if (url.origin !== env.REVIEW_ORIGIN || !reviewOrigins.has(url.origin) ||
        (origin !== null && origin !== url.origin)) return missing();
    const path = url.pathname;
    if (path !== "/api" && !path.startsWith("/api/")) {
      return env.ASSETS && (request.method === "GET" || request.method === "HEAD") ? env.ASSETS.fetch(request) : missing();
    }
    if (!env.AUTH_SECRET?.trim() || !encodedDigest.test(env.REVIEW_VERA_DIGEST ?? "") ||
        !encodedDigest.test(env.REVIEW_LEO_DIGEST ?? "") || env.REVIEW_VERA_DIGEST === env.REVIEW_LEO_DIGEST) {
      return unavailable();
    }
    if (path === "/api/review/login") {
      if (request.method !== "POST" || url.search) return missing();
      try {
        return await login(request, env);
      } catch {
        return unavailable();
      }
    }

    // Explicit game routes only. No account creation, OAuth, administrator or debug routes.
    if (path === "/api/languages" && request.method === "GET") return game.fetch(request, env as Env, ctx);
    const accountAction = request.method === "POST" && /^\/api\/auth\/(?:logout|delete)$/.test(path);
    if (!accountAction && !/^\/api\/(?:me|profile|progress|pool|duels|invites|friends|rooms|reports)(?:\/|$)/.test(path)) {
      return missing();
    }
    if (url.searchParams.has("token")) return unauthorized();
    // ReviewAccountDO extends AccountDO. Cloudflare's namespace type is invariant.
    const gameEnv = env as Env;
    const authorization = request.headers.get("Authorization");
    if (authorization === null && publicRoom(request, url)) return game.fetch(request, gameEnv, ctx);
    const token = authorization?.match(bearer)?.[1];
    if (!token) return unauthorized();
    // Invite previews and some room routes in the normal app accept anonymous users.
    // Check the actual session here as well, so a prefix alone never grants access.
    if ((await authenticate(token, gameEnv))?.provider !== "review") return unauthorized();
    const delegated = new Request(request);
    delegated.headers.set("Authorization", "Bearer " + token);
    return game.fetch(delegated, gameEnv, ctx);
  },
} satisfies ExportedHandler<ReviewEnv>;
