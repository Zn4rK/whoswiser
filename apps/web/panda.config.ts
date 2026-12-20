import { defineConfig } from "@pandacss/dev";
import { colors, keyframes, spacing } from "./src/styles/theme";
import { landing } from "./src/styles/landing";
import { base } from "./src/styles/base";
import { sofa } from "./src/styles/sofa";
import { deletion } from "./src/styles/deletion";
import { community } from "./src/styles/community";

export default defineConfig({
  preflight: false,
  include: ["./src/**/*.{ts,tsx}"],
  outdir: "styled-system",
  theme: { extend: { tokens: { colors, spacing }, keyframes } },
  globalCss: { ...base, ...sofa, ...landing, ...deletion, ...community },
});
