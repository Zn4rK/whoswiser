import { defineConfig } from "@pandacss/dev";
import { colors, keyframes } from "./src/styles/theme";
import { base } from "./src/styles/base";
import { play } from "./src/styles/play";
import { screens } from "./src/styles/screens";
import { sofa } from "./src/styles/sofa";

// Merge repeated media conditions without discarding the motion rules of another screen.
const globalCss: typeof base = {};
for (const sheet of [base, play, screens, sofa]) {
  for (const [selector, style] of Object.entries(sheet)) {
    const current = globalCss[selector];
    if (current) Object.assign(current, style);
    else globalCss[selector] = structuredClone(style);
  }
}

export default defineConfig({
  preflight: false,
  include: ["./src/**/*.{ts,tsx}"],
  outdir: "styled-system",
  theme: { extend: { tokens: { colors }, keyframes } },
  globalFontface: {
    Wiser: { src: 'url("../src/ui/wordmark.woff") format("woff")', fontDisplay: "swap", fontWeight: "200 1000" },
  },
  globalCss,
});
