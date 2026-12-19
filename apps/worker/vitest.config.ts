import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Each workerd instance loads the full question bank and builds a pool catalog.
  test: { maxWorkers: 2 },
  // Only test the API. No web build is needed for the Worker suite.
  plugins: [cloudflareTest({ wrangler: { configPath: "./wrangler.test.jsonc" } })],
});
