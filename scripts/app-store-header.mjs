// node scripts/app-store-header.mjs <output>
// App Store 21:9 product header. The central 1646 x 661 area survives all crops.
import { chromium } from "playwright-core";
import { mkdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

if (!process.argv[2]) throw Error("Usage: node scripts/app-store-header.mjs <output>");
const output = resolve(process.argv[2]);
await mkdir(output, { recursive: true });

async function data(file, type = "image/png") {
  const bytes = await readFile(new URL("../brand/" + file, import.meta.url));
  return `data:${type};base64,${bytes.toString("base64")}`;
}

const subjects = [
  ["sport", 838, 993, 256, -21], ["musik", 1350, 719, 278, -18],
  ["rymden", 2491, 770, 318, 5], ["vetenskap", 3020, 948, 251, 20],
];
const place = (x, y, d, angle = 0) =>
  `left:${x}px;top:${y}px;width:${d}px;transform:translate(-50%,-50%) rotate(${angle}deg)`;
const stars = [[387,930,50],[660,610,91],[862,673,30],[1214,978,50],[1476,509,40],
  [1520,908,64],[1560,855,21],[2235,525,56],[2310,1007,34],[2630,549,48],
  [2692,527,22],[3040,1192,66],[3235,807,48],[3477,718,83],[3371,1232,40],
  [456,1310,37],[1171,311,58],[1849,245,40],[2960,353,61],[2448,1347,56],[1284,1345,64]];
const icons = await Promise.all(subjects.map(async ([name, x, y, d, angle]) => {
  const src = await data(`Categories.xcassets/${name}.imageset/${name}.png`);
  return `<img style="${place(x,y,d,angle)}" src="${src}">`;
}));
const cards = [[1030,510,206,-14],[2724,1113,192,15],[3280,410,232,18],[555,1090,192,-19]];
const scene = `<!doctype html><meta charset="utf-8"><style>
  @font-face { font-family: Familjen; src:url(${await data("familjen_grotesk.ttf","font/ttf")}); font-weight:400 700 }
  body { margin:0; background:#ffb260 }
  main { width:3840px; height:1646px; position:relative; overflow:hidden; transform-origin:top left;
    background:radial-gradient(ellipse 52% 81% at 50% 49%, #fff8cc 5%, #ffe390 47%, #ffbe5e 84%, #ffa967) }
  main::before { content:""; position:absolute; inset:0;
    background:repeating-conic-gradient(from 6deg at 50% 49%, #fff7db5e 0deg 8.5deg, transparent 8.6deg 18deg);
    mask-image:radial-gradient(ellipse 68% 100% at 50% 49%, transparent 6%, black 47%, #0001) }
  img, svg, i { position:absolute; display:block }
  img { filter:drop-shadow(0 21px 14px #c455212e) }
  i { text-align:center; font:700 164px/1.37 Familjen; color:white; border:8px solid #fff9;
    border-radius:22%; background:linear-gradient(145deg,#c59aff,#8b50ed);
    box-shadow:inset 0 -12px 0 #6739b466, 0 11px 0 #a55ddc, 0 29px 35px #ae441d30 }
</style><main>
  ${stars.map(([x,y,d])=>`<svg style="${place(x,y,d)}" viewBox="0 0 40 40"><path fill="#fffdf3" d="M20 0 Q23 17 40 20 Q23 23 20 40 Q17 23 0 20 Q17 17 20 0Z"/></svg>`).join("")}
  ${cards.map(args => `<i style="${place(...args)}">?</i>`).join("")}
  ${icons.join("")}
  <img style="${place(1920,794,752,2)}" src="${await data("owl.png")}">
</main>`;

const browser = await chromium.launch({ channel: "chrome", args: ["--force-color-profile=srgb"] });
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 3840, height: 1646 } });
  await page.setContent(scene);
  await page.evaluate(async () => {
    await Promise.all([...document.images].map(img => img.decode()));
    await document.fonts.ready;
  });
  const bytes = await page.screenshot({ path: join(output, "ww-header.png"), omitBackground: false });
  if (bytes[25] !== 2) throw Error("Expected an opaque RGB PNG");
  await page.evaluate(() => { document.querySelector("main").style.transform = "scale(.3125)"; });
  await page.screenshot({ path: join(output, "preview-header.png"), clip: { x: 0, y: 0, width: 1200, height: 514 } });
} finally {
  await browser.close();
}
