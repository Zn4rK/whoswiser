import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [{
    name: "share-image",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "owl.png", source: readFileSync(new URL("../../brand/owl.png", import.meta.url)) });
    },
  }],
  build: { target: "es2022" },
  server: { proxy: { "/api": { target: "http://localhost:8787", ws: true } } },
});
