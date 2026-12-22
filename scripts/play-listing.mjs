// node scripts/play-listing.mjs <captures> <output>
// Expects sv/ and en/ with the five original Android screenshots in each.
import { chromium } from "playwright-core";
import { fileURLToPath } from "node:url";
import { resolve, join } from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const root = fileURLToPath(new URL("../", import.meta.url));
if (!process.argv[2] || !process.argv[3]) throw Error("Usage: node scripts/play-listing.mjs <captures> <output>");
const captures = resolve(process.argv[2]);
const output = resolve(process.argv[3]);
const viewport = { width: 1080, height: 1920 };
const gallery = [
  {
    screen: "question", hero: "owl.png", accents: ["djur", "vetenskap"],
    sv: ["En fråga.", "Fyra svar."], en: ["One question.", "Four choices."],
    palette: ["#fff0ad", "#ffba62", "#ffce7f"], angle: 6,
  },
  {
    screen: "categories", hero: "rymden", accents: ["musik", "sport"],
    sv: ["24 ämnen", "att välja på"], en: ["24 topics", "to explore"],
    palette: ["#f3e8ff", "#c5a5fb", "#e7bbf0"], angle: -8,
  },
  {
    screen: "home", hero: "play-duel.png", accents: ["mixed", "spel"],
    sv: ["På egen hand", "eller i duell"], en: ["Solo or", "head to head"],
    palette: ["#d9fff3", "#7dded3", "#abe8ec"], angle: 6,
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

async function url(path, mime = "image/png") {
  const data = await readFile(path);
  return `data:${mime};base64,${data.toString("base64")}`;
}

const brand = join(root, "brand");
const font = await url(join(brand, "familjen_grotesk.ttf"), "font/ttf");
function art(name) {
  return url(join(brand, name.endsWith(".png") ? name : `Categories.xcassets/${name}.imageset/${name}.png`));
}

// All lettering and decorative elements stay outside the capture.
async function poster(slide, lang) {
  const [light, edge, bottom] = slide.palette;
  const [hero, left, right] = await Promise.all([slide.hero, ...slide.accents].map(art));
  const original = await url(join(captures, lang, slide.screen + ".png"));
  const stars = [[711, 72, 47], [1004, 223, 32], [977, 47, 19], [49, 362, 35],
    [992, 552, 68], [1036, 488, 24], [97, 1031, 44], [54, 1085, 23], [1002, 1634, 52], [73, 1767, 68]];
  return `<!doctype html>
    <html lang="${lang}"><meta charset="utf-8">
    <style>
      @font-face { font-family: Familjen; src: url(${font}); font-weight: 400 700 }
      body {
        margin: 0; overflow: hidden; isolation: isolate; height: 100vh;
        background: radial-gradient(ellipse 104% 81% at 49% 9%, ${light} 8%, transparent 98%),
                    linear-gradient(172deg, ${edge} 42%, ${bottom});
      }
      body::before {
        content: ""; position: absolute; inset: 0;
        background: repeating-conic-gradient(from 6deg at 50% 49%, #ffffff40 0deg 8.5deg, transparent 8.7deg 17.9deg, #ffffff40 18deg);
        mask-image: linear-gradient(transparent, black 44%, #0008);
      }
      img, svg { position: absolute; display: block }
      h1 {
        margin: 0; position: absolute; top: 164px; left: 80px; transform: translateY(-50%);
        font: 700 126px/.95 Familjen; color: #281738; letter-spacing: -.052em;
        white-space: nowrap; width: max-content;
      }
      .hero, .accent { filter: drop-shadow(0 13px 10px #69284320) }
      .hero { width: 325px; right: 47px; top: 0; transform: rotate(${slide.angle}deg) }
      .accent { width: 144px }
      .left { left: 9px; top: 618px; transform: rotate(-17deg) }
      .right { right: 9px; top: 1225px; transform: rotate(17deg) }
      .capture {
        left: 162px; width: 756px; height: auto; top: 321px; border-radius: 40px;
        box-shadow: 0 11px 0 #461f4819, 0 24px 54px #58274626;
      }
    </style>
    <body>
      ${stars.map(([x, y, d]) => `<svg style="left:${x-d/2}px;top:${y-d/2}px" width="${d}" height="${d}" viewBox="0 0 40 40">
        <path fill="#fffdf3" d="M20 0 Q23 17 40 20 Q23 23 20 40 Q17 23 0 20 Q17 17 20 0Z"/>
      </svg>`).join("")}
      <h1>${slide[lang].join("<br>")}</h1>
      <img class="hero" src="${hero}" alt="">
      <img class="accent left" src="${left}" alt="">
      <img class="accent right" src="${right}" alt="">
      <img class="capture" src="${original}" alt="">
    </body></html>`;
}

const browser = await chromium.launch({ channel: "chrome", args: ["--force-color-profile=srgb"] });
try {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, offline: true });
  for (const lang of ["sv", "en"]) {
    await mkdir(join(output, lang), { recursive: true });
    const previews = [];
    for (const [index, slide] of gallery.entries()) {
      await page.setContent(await poster(slide, lang));
      await page.evaluate(async () => {
        await Promise.all([...document.images].map(img => img.decode()));
        await document.fonts.ready;
        const title = document.querySelector("h1");
        const size = Math.floor(126 * Math.min(1, 578 / title.offsetWidth));
        title.style.fontSize = size + "px";
        const screen = document.querySelector(".capture");
        if (screen.naturalWidth !== 1080 || screen.naturalHeight !== 2220) throw Error("Unexpected Android capture size");
        if (title.offsetHeight > innerHeight / 5 || size < 80) throw Error("Headline does not fit");
      });
      const bytes = await page.screenshot({ type: "png", omitBackground: false });
      if (bytes[24] !== 8 || bytes[25] !== 2 || bytes.readUInt32BE(16) !== viewport.width ||
          bytes.readUInt32BE(20) !== viewport.height) throw Error("Expected an opaque RGB 1080×1920 PNG");
      const file = join(output, lang, `ww-${lang}-0${index + 1}-${slide.screen}.png`);
      await writeFile(file, bytes);
      previews.push(`<img width="288" height="512" src="data:image/png;base64,${bytes.toString("base64")}">`);
      console.log(slide.screen, file);
    }
    const overview = await browser.newPage({ viewport: { width: 1536, height: 544 }, offline: true });
    await overview.setContent('<body style="display:flex;gap:16px;margin:16px;background:#fffaf5">' + previews.join(""));
    await overview.evaluate(() => Promise.all(Array.from(document.images, img => img.decode())));
    await overview.screenshot({ path: join(output, `preview-${lang}.png`) });
    await overview.close();
  }
} finally {
  await browser.close();
}
