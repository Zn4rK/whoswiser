// Shared App Store and Play creative, in display order.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const gallery = [
  {
    screen: "question", hero: "owl.png", accents: ["djur", "vetenskap"],
    sv: ["En fråga.", "Fyra svar."], en: ["One question.", "Four choices."],
    palette: ["#fff0ad", "#ffba62", "#ffce7f"], angle: 6,
  },
  {
    screen: "home", hero: "play-duel.png", accents: ["mixed", "spel"],
    sv: ["På egen hand", "eller i duell"], en: ["Solo or", "head to head"],
    palette: ["#d9fff3", "#7dded3", "#abe8ec"], angle: 6,
  },
  {
    screen: "categories", hero: "rymden", accents: ["musik", "sport"],
    sv: ["24 ämnen", "att välja på"], en: ["24 topics", "to explore"],
    palette: ["#f3e8ff", "#c5a5fb", "#e7bbf0"], angle: -8,
  },
  {
    screen: "sofa", hero: "play-sofa.png", accents: ["tv-serier", "mat-och-dryck"],
    sv: ["Hela soffan", "får rösta"], en: ["Everyone", "gets a vote"],
    palette: ["#ffefdf", "#ffac96", "#ffcbc9"], angle: -3,
  },
  {
    screen: "results", hero: "play-trophy.png", accents: ["kungligheter-och-makthavare", "geografi"],
    sv: ["Vem tar", "hem segern?"], en: ["Who wins", "the round?"],
    palette: ["#fff2c4", "#ffc24e", "#ffa577"], angle: -5,
  },
];

const brand = fileURLToPath(new URL("../brand/", import.meta.url));
export const png = bytes => "data:image/png;base64," + bytes.toString("base64");
export const font = (await readFile(join(brand, "familjen_grotesk.ttf"))).toString("base64");
export async function art(name) {
  return png(await readFile(join(brand, name.endsWith(".png") ? name : `Categories.xcassets/${name}.imageset/${name}.png`)));
}

export function checkPoster(bytes, viewport) {
  // PNG IHDR bit depth 8, colour type 2 (opaque RGB).
  if (bytes[24] !== 8 || bytes[25] !== 2 || bytes.readUInt32BE(16) !== viewport.width ||
      bytes.readUInt32BE(20) !== viewport.height) throw Error("Expected an opaque RGB PNG in the target size");
}

export async function preview(browser, slides, viewport, path) {
  const height = Math.round(288 * viewport.height / viewport.width);
  const overview = await browser.newPage({ viewport: { width: 1536, height: height + 32 }, offline: true });
  const images = slides.map(bytes => `<img width="288" src="${png(bytes)}">`).join("");
  await overview.setContent('<body style="display:flex;align-items:start;gap:16px;margin:16px;background:#fffaf5">' + images);
  await overview.evaluate(() => Promise.all([...document.images].map(img => img.decode())));
  await overview.screenshot({ path });
  await overview.close();
}
