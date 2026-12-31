import { defineConfig, defineGlobalStyles } from "@pandacss/dev";
import { colors, keyframes, spacing } from "./src/styles/theme";
import { landing } from "./src/styles/landing";
import { base } from "./src/styles/base";
import { sofa } from "./src/styles/sofa";
import { sofaMap } from "./src/styles/sofa-map";
import { ballot } from "./src/styles/ballot";
import { deletion } from "./src/styles/deletion";
import { community } from "./src/styles/community";
import { guide } from "./src/styles/guide";

// A media query can contain rules from several screens. Spreading the sheets
// directly would discard every earlier selector in the same query.
const globalCss = defineGlobalStyles({});
for (const sheet of [base, sofa, sofaMap, ballot, landing, deletion, community, guide]) {
  for (const [selector, rules] of Object.entries(sheet)) {
    Object.assign(globalCss[selector] ??= {}, rules);
  }
}

export default defineConfig({
  preflight: false,
  include: ["./src/**/*.{ts,tsx}"],
  outdir: "styled-system",
  theme: { extend: { tokens: { colors, spacing }, keyframes } },
  globalCss,
});
