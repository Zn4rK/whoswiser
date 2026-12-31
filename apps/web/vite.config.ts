import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { defineConfig } from "vite";
import englishTotals from "../../packages/shared/src/questions/counts.en.json";
import { publicGuides } from "./build-guides";

// Publish counts only. The bank and answer keys stay out of browser bundles.
const questions = JSON.parse(readFileSync(new URL("../../packages/shared/src/questions/bank.sv.json", import.meta.url), "utf8")) as { category: string }[];
const totals: Record<string, number> = {};
for (const { category } of questions) totals[category] = (totals[category] ?? 0) + 1;

// Pack the native meshes once. Only byte offsets and the content-addressed URL
// go into the room module. A question change never downloads another asset.
const dir = new URL("../../brand/topics/", import.meta.url);
const ranges: Record<string, [number, number]> = {};
let offset = 0;
const chunks = readdirSync(dir).filter(name => name.endsWith(".bin")).sort().map(name => {
  const mesh = readFileSync(new URL(name, dir));
  ranges[name.slice(0, -4)] = [offset, offset + mesh.length];
  offset += mesh.length;
  return mesh;
});
const source = gzipSync(Buffer.concat(chunks), { level: 9 });
const hash = createHash("sha256").update(source).digest("hex").slice(0, 12);
const fileName = `assets/topics-${hash}.bin`;

export default defineConfig({
  define: {
    __CATEGORY_TOTALS__: JSON.stringify({ sv: totals, en: englishTotals }),
    __TOPIC_PACK__: JSON.stringify({ url: "/" + fileName, ranges }),
  },
  plugins: [publicGuides(new URL("../../brand/", import.meta.url), new URL("./src/guide-language.ts", import.meta.url)), {
    name: "topic-models",
    configureServer(server) {
      server.middlewares.use("/" + fileName, (_, res) => {
        res.setHeader("Content-Type", "application/octet-stream");
        res.end(source);
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName, source });
    },
  }, {
    name: "share-image",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "owl.png", source: readFileSync(new URL("../../brand/owl.png", import.meta.url)) });
    },
  }],
  build: { target: "es2022", rollupOptions: { input: ["index.html", "map.html"] } },
  server: { proxy: { "/api": { target: "http://localhost:8787", ws: true } } },
});
