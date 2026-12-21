// Generate one set of resting poses for the native apps and the web.
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { PNG } from "pngjs";
import { build } from "vite";

const source = new URL("../brand/topics/", import.meta.url);
const catalog = new URL("../brand/Categories.xcassets/", import.meta.url);
const target = new URL("../apps/web/src/ui/", import.meta.url);
const ids = (await readdir(source)).filter(f => f.endsWith(".bin")).sort().map(f => f.slice(0, -4));
const meshes = await Promise.all(ids.map(id => readFile(new URL(id + ".bin", source), "base64")));
const symbols = ["friends", "code"];
const pieces = await Promise.all(symbols.map(id => readFile(new URL("../" + id + ".bin", source), "base64")));
const side = 192;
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
  const { image, png, icons } = await page.evaluate(({ meshes, pieces, columns, side }) => {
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
    function render(mesh) {
      const bytes = Uint8Array.from(atob(mesh), c => c.charCodeAt(0));
      const draw = renderer.bind(Rig.readMesh("topic", bytes.buffer));
      draw(1);
      if (gl.isContextLost()) throw new Error("Lost WebGL during rendering");
    }
    for (const [i, mesh] of meshes.entries()) {
      render(mesh);
      ctx.drawImage(surface, i % columns * side, Math.floor(i / columns) * side, side, side);
    }
    // The friends and code illustrations also appear at larger sizes in the lobby.
    const icons = pieces.map(mesh => {
      render(mesh);
      return { png: surface.toDataURL("image/png"), webp: surface.toDataURL("image/webp", .9) };
    });
    renderer.release();
    return { image: sheet.toDataURL("image/webp", .9), png: sheet.toDataURL("image/png"), icons };
  }, { meshes, pieces, columns, side });
  if (!image.startsWith("data:image/webp;base64,")) throw new Error("Missing WebP encoder");
  // Both Xcode and Gradle read these lossless tiles directly from the catalog.
  const sheet = PNG.sync.read(Buffer.from(png.split(",")[1], "base64"));
  for (const [i, id] of ids.entries()) {
    const dir = new URL(id + ".imageset/", catalog);
    const tile = new PNG({ width: side, height: side });
    PNG.bitblt(sheet, tile, i % columns * side, Math.floor(i / columns) * side, side, side, 0, 0);
    const contents = {
      images: [{ filename: id + ".png", idiom: "universal" }],
      info: { author: "xcode", version: 1 },
      properties: { "template-rendering-intent": "original" },
    };
    await mkdir(dir, { recursive: true });
    await writeFile(new URL(id + ".png", dir), PNG.sync.write(tile));
    await writeFile(new URL("Contents.json", dir), JSON.stringify(contents, null, 2) + "\n");
  }
  await writeFile(new URL("topic-posters.webp", target), Buffer.from(image.split(",")[1], "base64"));
  await writeFile(new URL("topic-posters.json", target), JSON.stringify({ columns, ids }, null, 2) + "\n");
  for (const [i, id] of symbols.entries()) {
    for (const [ext, data] of Object.entries(icons[i])) {
      await writeFile(new URL(`../${id}.${ext}`, source), Buffer.from(data.split(",")[1], "base64"));
    }
  }
  console.log("Rendered", ids.length, "topic posters and", symbols.length, "game icons");
} finally {
  await browser.close();
}
