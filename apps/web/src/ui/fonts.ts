import bricolage from "@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wdth-normal.woff2?url";
import familjen from "@fontsource-variable/familjen-grotesk/files/familjen-grotesk-latin-wght-normal.woff2?url";

const FACES = [
  new FontFace("Bricolage Grotesque Variable", `url(${bricolage}) format("woff2")`, { weight: "200 800", stretch: "75% 100%" }),
  new FontFace("Familjen Grotesk Variable", `url(${familjen}) format("woff2")`, { weight: "400 700" }),
];

/**
 * Bundled fonts (inlined in the demo build), so nothing is fetched from a font CDN.
 * Resolves once they are usable, because the topic reveal measures text to fit it;
 * gives up after a moment so a font problem never blocks the game.
 */
export function installFonts(timeoutMs = 2000): Promise<void> {
  const loaded = Promise.all(
    FACES.map(async (face) => {
      document.fonts.add(face);
      await face.load();
    }),
  ).then(
    () => undefined,
    () => undefined,
  );
  return Promise.race([loaded, new Promise<void>((resolve) => setTimeout(resolve, timeoutMs))]);
}
