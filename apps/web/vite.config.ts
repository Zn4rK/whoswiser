import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

/**
 * Two builds:
 *  - default: the real client in dist/, served by the Worker (same origin, RemoteBackend).
 *  - `--mode demo`: one self-contained HTML file in dist-demo/ that runs on LocalBackend, fully offline.
 */
export default defineConfig(({ mode }) => {
  const demo = mode === "demo";
  return {
    base: demo ? "./" : "/",
    define: { __DEMO__: JSON.stringify(demo) },
    plugins: demo ? [viteSingleFile()] : [{
      name: "share-image",
      generateBundle() {
        this.emitFile({ type: "asset", fileName: "owl.png", source: readFileSync(new URL("../../brand/owl.png", import.meta.url)) });
      },
    }],
    build: { outDir: demo ? "dist-demo" : "dist", emptyOutDir: true, target: "es2022" },
    server: { proxy: { "/api": { target: "http://localhost:8787", ws: true } } },
  };
});
