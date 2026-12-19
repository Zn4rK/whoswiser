import bricolage from "@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wdth-normal.woff2?url";
import familjen from "@fontsource-variable/familjen-grotesk/files/familjen-grotesk-latin-wght-normal.woff2?url";

const FACES = [
  new FontFace("Bricolage Grotesque Variable", `url(${bricolage}) format("woff2")`, { weight: "200 800", stretch: "75% 100%" }),
  new FontFace("Familjen Grotesk Variable", `url(${familjen}) format("woff2")`, { weight: "400 700" }),
];

// Local font files keep the guest and TV screens independent of a font CDN.
export function installFonts() {
  for (const face of FACES) {
    document.fonts.add(face);
    void face.load().catch(() => { /* Use the system fallback. */ });
  }
}
