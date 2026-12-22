// node scripts/app-store-listing.mjs <captures> <output> [iPhone iPad iPhoneMedium]
// Supply original iPhone/{sv,en} and iPad/{sv,en} simulator captures.
// The optional smaller iPhone layout fits the same phone captures without cropping.
import { chromium } from "playwright-core";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { art, checkPoster, font, gallery, png, preview } from "./store-gallery.mjs";

const [captures, output, ...targets] = process.argv.slice(2);
const devices = {
  iPhone: { width: 1320, height: 2868 },
  iPad: { width: 2064, height: 2752 },
  iPhoneMedium: { width: 1206, height: 2622 },
};
if (!targets.length) targets.push("iPhone", "iPad");
if (!captures || !output || targets.some(target => !Object.hasOwn(devices, target))) {
  throw Error("Usage: node scripts/app-store-listing.mjs <captures> <output> [iPhone iPad iPhoneMedium]");
}

// Keep the full app view at its native aspect ratio. Only the space outside it
// is used for lettering, illustrations and the category pins.
async function poster(slide, lang, source) {
  const [light, edge, bottom] = slide.palette;
  const [hero, left, right] = await Promise.all([slide.hero, ...slide.accents].map(art));
  const original = png(await readFile(join(captures, source, lang, slide.screen + ".png")));
  const tablet = source === "iPad";
  const headerStars = tablet ? [[74, 2.6, 3], [94, 10, 2.5], [94, 2.6, 1.8]]
    : [[65, 3.2, 4], [94, 11, 2.8], [91, 2, 1.7]];
  const stars = [...headerStars, [4, 17.5, 2.7],
    [95.3, 29, 4.7], [97.5, 26.4, 1.6], [6.3, 53, 3.2], [3, 55.2, 1.7],
    [94.2, 85, 3.7], [4.6, 92, 4.6]];
  return `<!doctype html>
    <html lang="${lang}"><meta charset="utf-8">
    <style>
      @font-face { font-family: Familjen; src: url(data:font/ttf;base64,${font}); font-weight: 400 700 }
      body {
        margin: 0; height: 100vh; overflow: hidden;
        background: radial-gradient(ellipse 104% 81% at 49% 9%, ${light} 8%, transparent 98%),
                    linear-gradient(172deg, ${edge} 42%, ${bottom});
      }
      body::before {
        content: ""; position: absolute; inset: 0;
        background: repeating-conic-gradient(from 6deg at 50% 49%, #ffffff40 0deg 8.5deg, transparent 8.7deg 17.9deg, #ffffff40 18deg);
        mask-image: linear-gradient(transparent, black 44%, #0008);
      }
      img, svg { position: absolute; display: block }
      svg { transform: translate(-50%, -50%) }
      h1 {
        margin: 0; position: absolute; top: 8%; left: 7%; transform: translateY(-50%);
        font: 700 12.2vw/.95 Familjen; color: #281738; letter-spacing: -.052em;
        white-space: nowrap; width: max-content;
      }
      .hero, .accent { filter: drop-shadow(0 .8vw .75vw #69284320) }
      .hero { width: 31%; right: 4%; top: 8%; transform: translateY(-50%) rotate(${slide.angle}deg) }
      .accent { width: 8.6% }
      .left { left: .65%; top: 34%; transform: rotate(-17deg) }
      .right { right: .65%; top: 66%; transform: rotate(17deg) }
      .capture {
        left: 10%; width: 80%; height: auto; top: 16%; border-radius: 6.4vw;
        box-shadow: 0 .75vw 0 #461f4819, 0 1.3vw 3vw #58274626;
      }
      @media (min-aspect-ratio: 2/3) {
        h1 { font-size: 7.75vw; left: 7.75%; top: 6.7% }
        .hero { width: 17%; right: 7.75%; top: 6.7% }
        .capture { top: 13.4%; width: 83.8%; left: 8.1%; border-radius: 2.5vw }
        .accent { width: 6.7% }
      }
    </style>
    <body>
      ${stars.map(([x, y, d]) => `<svg style="left:${x}%;top:${y}%;width:${d}vw" viewBox="0 0 40 40">
        <path fill="#fffdf3" d="M20 0 Q23 17 40 20 Q23 23 20 40 Q17 23 0 20 Q17 17 20 0Z"/>
      </svg>`).join("")}
      <h1>${slide[lang].join(tablet ? " " : "<br>")}</h1>
      <img class="hero" src="${hero}" alt="">
      <img class="accent left" src="${left}" alt="">
      <img class="accent right" src="${right}" alt="">
      <img class="capture" src="${original}" alt="">
    </body></html>`;
}

async function fit({ width, height }) {
  await Promise.all([...document.images].map(img => img.decode()));
  await document.fonts.ready;
  const screen = document.querySelector(".capture");
  if (screen.naturalWidth !== width || screen.naturalHeight !== height) {
    throw Error(`Expected an original ${width}×${height} screenshot`);
  }
  const title = document.querySelector("h1");
  const artwork = document.querySelector(".hero");
  const space = artwork.offsetLeft - title.offsetLeft - innerWidth * .03;
  const size = parseFloat(getComputedStyle(title).fontSize) * Math.min(1, space / title.offsetWidth);
  title.style.fontSize = Math.floor(size) + "px";
  const box = title.getBoundingClientRect();
  if (box.top < 0 || box.bottom >= screen.offsetTop || box.right >= artwork.offsetLeft ||
      screen.offsetTop + screen.offsetHeight > innerHeight) throw Error("Slide contents do not fit");
}

const browser = await chromium.launch({ channel: "chrome", args: ["--force-color-profile=srgb"] });
try {
  const page = await browser.newPage({ offline: true, deviceScaleFactor: 1 });
  for (const target of targets) {
    const source = target === "iPad" ? "iPad" : "iPhone";
    const viewport = devices[target];
    for (const lang of ["sv", "en"]) {
      const dir = resolve(output, target, lang);
      await mkdir(dir, { recursive: true });
      await page.setViewportSize(viewport);
      const previews = [];
      for (const [index, slide] of gallery.entries()) {
        await page.setContent(await poster(slide, lang, source));
        await page.evaluate(fit, devices[source]);
        const bytes = await page.screenshot({ type: "png", omitBackground: false });
        checkPoster(bytes, viewport);
        const file = join(dir, `0${index + 1}-${slide.screen}.png`);
        await writeFile(file, bytes);
        previews.push(bytes);
        console.log(file);
      }
      await preview(browser, previews, viewport, join(output, target, `preview-${lang}.png`));
    }
  }
} finally {
  await browser.close();
}
