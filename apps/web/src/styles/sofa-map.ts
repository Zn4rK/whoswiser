import { defineGlobalStyles } from "@pandacss/dev";
import { edge, lip, radius, space, typography } from "./theme";

export const sofaMap = defineGlobalStyles({
  ".sofa-map-notice": {
    display: "inline-flex", alignItems: "center", gap: ".4em", alignSelf: "center",
    padding: ".35em .76em", borderRadius: "2em", ...typography.action, fontSize: ".9em",
    color: "var(--colors-accent)", background: "var(--colors-mist)",
  },
  ".sofa-map-notice svg, .sofa-map-body h2 svg, .sofa-map-play .sofa-cta svg, .sofa-map-meta svg": {
    width: "1.2em", height: "1.2em", flex: "none",
  },
  ".sofa-map-stage[data-started=false] :is(.sofa-map-body > *, .sofa-map-rule)": { opacity: "0" },
  ".sofa .sofa-map-stage h1": { paddingBlock: `${space.tight} ${space.detail}` },
  ".sofa .sofa-map-rule": {
    gridArea: "4 / 2 / auto / -2", paddingBottom: space.item, color: "#684353",
    ...typography.label, fontSize: ".85em",
  },
  ".sofa-map-body": {
    display: "grid", gap: space.item, gridTemplateColumns: "minmax(0, 1fr)",
    width: "100%", textAlign: "left", alignItems: "center",
  },
  ".sofa-map-canvas": {
    position: "relative", isolation: "isolate", width: "100%", height: "clamp(180px, 35dvh, 23em)",
    minWidth: "0", overflow: "hidden", borderRadius: radius.panel, background: "#b4dfef",
    boxShadow: lip, border: edge.tint,
  },
  ".sofa-map-canvas > span": {
    position: "absolute", inset: "0", display: "grid", placeItems: "center", ...typography.action,
  },
  ".sofa-map-play, .sofa-map-results": {
    display: "grid", gap: space.tight, width: "100%", gridTemplateColumns: "minmax(0, 1fr)",
  },
  ".sofa-map-caption, .sofa-map-meta": {
    display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center",
    gap: space.detail, fontSize: ".86em", color: "var(--colors-muted)", fontVariantNumeric: "tabular-nums",
  },
  ".sofa-map-caption strong": { color: "var(--colors-accent)" },
  ".sofa-map-meta > *": { display: "inline-flex", alignItems: "center", gap: ".35em" },
  ".sofa-map-meta a": { color: "var(--colors-accent)", textUnderlineOffset: ".18em", paddingBlock: space.tight },
  ".sofa-map-play .sofa-cta": {
    width: "100%", fontSize: "max(16px, .94em)", display: "flex", alignItems: "center",
    justifyContent: "center", gap: ".45em", padding: `${space.item} ${space.inset}`, minHeight: "56px",
  },
  ".sofa-map-play .sofa-cta[data-locked=true]": { background: "var(--colors-mist)", color: "var(--colors-accent)" },
  ".sofa-map-body h2": {
    display: "flex", alignItems: "center", gap: ".36em", fontSize: "1.2em", color: "var(--colors-ink)",
  },
  ".sofa-map-body h2 svg": { color: "var(--colors-accent)" },
  ".sofa-map-place": {
    display: "grid", gap: space.tight, background: "white", borderRadius: radius.action,
    padding: space.inset, border: edge.light, boxShadow: lip, marginBottom: space.detail,
  },
  ".sofa-map-place p": { fontSize: ".94em", textWrap: "pretty", color: "var(--colors-muted)" },
  ".sofa-map-ranks": { margin: "0", padding: "0", listStyle: "none", display: "grid", gap: space.detail },
  ".sofa-map-rank": {
    minWidth: "0", display: "flex", gap: ".42em", border: edge.light, alignItems: "center",
    background: "white", borderRadius: radius.field, padding: ".43em .68em", fontSize: ".94em",
    ...typography.label, fontVariantNumeric: "tabular-nums",
  },
  ".sofa-map-rank > b": {
    ...typography.number, display: "grid", placeItems: "center", borderRadius: "50%", flex: "none",
    width: "1.66em", height: "1.66em", background: "#301b45", color: "white",
  },
  ".sofa-map-name": { flex: "1", minWidth: "0", overflowWrap: "anywhere", textAlign: "left" },
  ".sofa-map-rank strong": { whiteSpace: "nowrap" },
  ".sofa-map-rank[data-self=true]": { borderColor: "var(--colors-accent)", background: "var(--colors-mist)" },
  ".sofa-map-rank[data-self=true] > b": { background: "#7139bf" },
  ".sofa-map-rank small": { color: "var(--colors-accent)", ...typography.action },
  ".sofa-map-point, .sofa-map-miss": {
    background: "var(--colors-correct)", color: "#36551a", ...typography.action,
    padding: ".18em .48em", borderRadius: "2em", whiteSpace: "nowrap",
  },
  ".sofa-map-miss": { color: "#922443", background: "var(--colors-incorrect)" },
  ".sofa.phone .sofa-map-play .sofa-map-caption": { flexWrap: "nowrap" },
  ".sofa.phone .sofa-map-caption > span": { whiteSpace: "nowrap" },
  ".sofa.phone .sofa-map-stage": { maxWidth: "36em" },
  // Give the map the space left by the question and button. A small screen
  // can still scroll past the minimum map size or a long list of results.
  ".sofa.phone .sofa-map-stage:not(.show-picks)": {
    display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gridTemplateRows: "auto minmax(min-content, 1fr)",
    alignItems: "stretch", height: "min(48em, calc(100dvh - var(--safe-top) - var(--safe-bottom) - var(--spacing-inset) - 44px))",
    minHeight: "min-content",
  },
  ".sofa.phone .sofa-map-stage:not(.show-picks) .sofa-map-body": { gridTemplateRows: "minmax(200px, 1fr) auto" },
  ".sofa.phone .sofa-map-stage:not(.show-picks) .sofa-map-canvas": { height: "100%" },
  ".sofa.tv .sofa-map-play": {
    padding: space.inset, gap: space.item, background: "white", border: edge.light, boxShadow: lip, borderRadius: radius.panel,
  },
  ".sofa.tv .sofa-map-play progress": {
    width: "100%", height: ".45em", border: "0", borderRadius: "1em", appearance: "none",
    overflow: "hidden", background: "var(--colors-mist)", accentColor: "var(--colors-accent)",
  },
  ".sofa-map-play progress::-webkit-progress-bar": { background: "var(--colors-mist)" },
  ".sofa-map-play progress::-webkit-progress-value": { background: "var(--colors-accent)", borderRadius: "1em" },
  ".sofa.tv .sofa-map-name": { whiteSpace: "nowrap", textOverflow: "ellipsis", overflow: "hidden" },
  ".sofa.tv .sofa-map-play .sofa-guests": { justifyContent: "flex-start" },
  ".sofa.tv .sofa-map-play .sofa-guests > span": { paddingInline: ".8em" },
  "@media (min-aspect-ratio: 11/10) and (min-width: 661px)": {
    // Match AirPlay: keep the full-height map still while the right column
    // changes from answer progress to the target and ranked distances.
    ".sofa.tv .sofa-map-stage": {
      display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.04fr)",
      gridTemplateRows: "1fr auto auto 1fr", gap: "0 .9em",
    },
    ".sofa.tv .sofa-map-body": { display: "contents" },
    ".sofa.tv .sofa-map-canvas": { gridArea: "1 / 1 / -1 / 2", height: "22em" },
    ".sofa.tv .sofa-map-stage .sofa-question": {
      gridArea: "2 / 2", gridTemplateColumns: ".8em minmax(0, 1fr) .8em", marginBottom: ".5em",
    },
    ".sofa.tv .sofa-map-stage header": {
      gridArea: "1 / 1 / auto / -1", justifyContent: "space-between", margin: "0 0 .45em",
    },
    ".sofa.tv .sofa-map-stage .sofa-heading": { marginTop: ".55em", fontSize: ".96em" },
    ".sofa.tv .sofa-map-stage h1": { fontSize: "1.32em", paddingBlock: ".22em" },
    ".sofa.tv .sofa-map-play, .sofa.tv .sofa-map-results": { gridArea: "3 / 2", textAlign: "left" },
    ".sofa.tv .sofa-map-results": { fontSize: ".91em", gap: ".38em" },
    ".sofa.tv .sofa-map-place": { padding: ".56em .82em", gap: ".36em" },
    ".sofa.tv .sofa-map-place p": { lineHeight: "1.22" },
    ".sofa.tv .sofa-map-rank": { padding: ".27em .58em" },
    ".sofa.tv .sofa-map-play .sofa-map-caption": { ...typography.action, fontSize: "1.1em", color: "var(--colors-accent)" },
  },
  "@media (min-aspect-ratio: 3/2) and (max-height: 520px)": {
    ".sofa.phone .sofa-map-stage:not(.show-picks)": {
      width: "100%", maxWidth: "none", gridTemplateColumns: "minmax(0, .85fr) minmax(0, 1fr)",
      gridTemplateRows: "auto auto", alignItems: "center", height: "calc(100dvh - var(--safe-top) - var(--safe-bottom))",
    },
    ".sofa.phone .sofa-map-stage:not(.show-picks) .sofa-map-body": { display: "contents" },
    ".sofa.phone .sofa-map-stage:not(.show-picks) .sofa-map-canvas": {
      gridArea: "1 / 2 / 3 / 3", minHeight: "220px",
    },
    ".sofa.phone .sofa-map-stage h1": { fontSize: "1.1em" },
    ".sofa.phone .sofa-map-stage .sofa-heading": { marginTop: space.tight, fontSize: ".88em" },
    ".sofa.phone .sofa-map-play .sofa-cta": { minHeight: "48px" },
  },
  "@media (prefers-reduced-motion: no-preference)": {
    ".sofa-map-results": { animation: "sofa-in .22s var(--glide) backwards" },
    ".sofa-map-point": { animation: "answer-hit .36s ease-out" },
    ".sofa-map-play progress::-webkit-progress-value": { transition: "width .18s var(--glide)" },
  },
});
