import "@fontsource-variable/familjen-grotesk/wght.css";
import nunito from "../../../../brand/nunito.woff?url";

// Familjen is split by Unicode range. Only fetch extended glyphs when a name or question needs them.
export function installFonts() {
  const display = new FontFace("Nunito", `url(${nunito}) format("woff")`, { weight: "200 1000", display: "swap" });
  document.fonts.add(display);
  void display.load().catch(() => { /* Use the system fallback. */ });
}
