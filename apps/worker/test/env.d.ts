import type { Env as WorkerEnv } from "../src/env";
import type { ReviewAccountDO } from "../src/review-account-do";

declare global {
  namespace Cloudflare {
    interface Env extends WorkerEnv {
      REVIEW_ACCOUNTS: DurableObjectNamespace<ReviewAccountDO>;
      PLAY_REVIEW_ACCOUNTS: DurableObjectNamespace<ReviewAccountDO>;
    }
    interface GlobalProps {
      mainModule: typeof import("../src/index");
    }
  }
}
