// Run after changing a topic mesh or the web shader. No browser is needed at site build time.
import { readdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { build } from "vite";

const source = new URL("../brand/topics/", import.meta.url);
const target = new URL("../apps/web/src/ui/", import.meta.url);
const ids = (await readdir(source)).filter(f => f.endsWith(".bin")).sort().map(f => f.slice(0, -4));
const meshes = await Promise.all(ids.map(id => readFile(new URL(id + ".bin", source), "base64")));
const columns = Math.ceil(Math.sqrt(ids.length));
const [rig] = await build({
  configFile: false, publicDir: false, logLevel: "warn",
  build: {
    write: false,
    lib: { entry: fileURLToPath(new URL("rig.ts", target)), formats: ["iife"], name: "Rig" },
  },
});
const browser = await chromium.launch({
  ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" }),
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: rig.output[0].code });
  const image = await page.evaluate(({ meshes, columns }) => {
    const side = 192;
    const sheet = document.createElement("canvas");
    sheet.width = columns * side;
    sheet.height = Math.ceil(meshes.length / columns) * side;
    const ctx = sheet.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    const surface = document.createElement("canvas");
    surface.width = surface.height = side * 2;
    const gl = Rig.context(surface);
    const renderer = gl && Rig.makeRenderer(gl);
    if (!renderer) throw new Error("WebGL is required to render the topic posters");
    for (const [i, mesh] of meshes.entries()) {
      const bytes = Uint8Array.from(atob(mesh), c => c.charCodeAt(0));
      const draw = renderer.bind(Rig.readMesh("topic", bytes.buffer));
      draw(1);
      if (gl.isContextLost()) throw new Error("Lost WebGL during rendering");
      ctx.drawImage(surface, i % columns * side, Math.floor(i / columns) * side, side, side);
    }
    renderer.release();
    return sheet.toDataURL("image/webp", .9);
  }, { meshes, columns });
  if (!image.startsWith("data:image/webp;base64,")) throw new Error("Missing WebP encoder");
  await writeFile(new URL("topic-posters.webp", target), Buffer.from(image.split(",")[1], "base64"));
  await writeFile(new URL("topic-posters.json", target), JSON.stringify({ columns, ids }, null, 2) + "\n");
  console.log("Rendered", ids.length, "topic posters");
} finally {
  await browser.close();
}
