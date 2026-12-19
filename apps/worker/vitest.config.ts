import { defineWorkersConfig } from "@cloudflare/vitest-pool-workers/config";

export default defineWorkersConfig({
  test: {
    poolOptions: {
      workers: {
        // Tests exercise the API only; static assets are left out so no web build is needed.
        // Per-test storage isolation can't snapshot SQLite objects that hold WebSockets;
        // every test signs up its own players instead.
        isolatedStorage: false,
        wrangler: { configPath: "./wrangler.test.jsonc" },
      },
    },
  },
});
