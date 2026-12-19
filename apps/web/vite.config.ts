import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

// Publish counts only. The bank and answer keys stay out of browser bundles.
const questions = JSON.parse(readFileSync(new URL("../../packages/shared/src/questions/bank.sv.json", import.meta.url), "utf8")) as { category: string }[];
const totals: Record<string, number> = {};
for (const { category } of questions) totals[category] = (totals[category] ?? 0) + 1;

export default defineConfig({
  define: { __CATEGORY_TOTALS__: JSON.stringify(totals) },
  plugins: [{
    name: "share-image",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "owl.png", source: readFileSync(new URL("../../brand/owl.png", import.meta.url)) });
    },
  }],
  build: { target: "es2022" },
  server: { proxy: { "/api": { target: "http://localhost:8787", ws: true } } },
});
