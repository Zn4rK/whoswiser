import { defineConfig } from "@pandacss/dev";
import { colors, keyframes } from "./src/styles/theme";
import { base } from "./src/styles/base";
import { sofa } from "./src/styles/sofa";

export default defineConfig({
  preflight: false,
  include: ["./src/**/*.{ts,tsx}"],
  outdir: "styled-system",
  theme: { extend: { tokens: { colors }, keyframes } },
  globalFontface: {
    Wiser: { src: 'url("../src/ui/wordmark.woff") format("woff")', fontDisplay: "swap", fontWeight: "200 1000" },
  },
  globalCss: { ...base, ...sofa },
});
