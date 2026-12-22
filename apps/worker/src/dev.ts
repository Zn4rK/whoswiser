// This entry point is used only by local Wrangler and integration tests.
// wrangler.jsonc deploys index.ts, which never imports this module.
import app from "./index";
import { accountStub, type Env } from "./env";
import { digest, randomKey, authenticate } from "./auth";
import { ReviewAccountDO } from "./review-account-do";
export * from "./index";
export { ReviewAccountDO };
// Model two deployments with distinct account namespaces in the local test Worker.
export class PlayReviewTestAccountDO extends ReviewAccountDO {}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/auth/test-account" || request.method !== "POST" ||
        !["127.0.0.1", "localhost", "test"].includes(url.hostname) || env.AUTH_SECRET !== "dev-only-secret-change-me") {
      return app.fetch(request, env, ctx);
    }
    const guest = await authenticate(request.headers.get("Authorization")?.replace(/^Bearer /, ""), env);
    if (!guest || guest.provider) return new Response(null, { status: 403 });
    const accounts = accountStub(env);
    const state = randomKey(), challenge = randomKey();
    const code = await accounts.ready(state, {
      provider: "google", intent: "link", guest: guest.id, challenge, nonce: randomKey(), pkce: randomKey(),
    }, { subject: "simulator:" + guest.id });
    const result = await accounts.finish(state, await digest(code), challenge, guest.id);
    return Response.json(result);
  },
} satisfies ExportedHandler<Env>;
