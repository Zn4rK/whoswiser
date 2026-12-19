import nunito from "../../../../brand/nunito.woff?url";
import familjen from "@fontsource-variable/familjen-grotesk/files/familjen-grotesk-latin-wght-normal.woff2?url";

const FACES = [
  new FontFace("Nunito", `url(${nunito}) format("woff")`, { weight: "200 1000" }),
  new FontFace("Familjen Grotesk Variable", `url(${familjen}) format("woff2")`, { weight: "400 700" }),
];

// Local font files keep the guest and TV screens independent of a font CDN.
export function installFonts() {
  for (const face of FACES) {
    document.fonts.add(face);
    void face.load().catch(() => { /* Use the system fallback. */ });
  }
}
