import { defineGlobalStyles } from "@pandacss/dev";
import { artRays, edge, panels, radius, raised, space, sunshine } from "./theme";

export const guide = defineGlobalStyles({
  ".guide-page :is(.guide-cover,.guide-body)": { maxWidth: "1000px" },
  ".guide-page .guide-cover": {
    display: "grid", gridTemplateColumns: "minmax(0,1fr) 24%", alignItems: "center",
    borderRadius: radius.panel, boxShadow: raised, isolation: "isolate", overflow: "clip",
    backgroundImage: sunshine, gap: "4%", marginBlock: space.inset,
    padding: `clamp(${space.roomy}, 4.5vw, 52px)`,
  },
  ".guide-page.integritet .guide-cover": panels.duel,
  ".guide-cover h1": { fontSize: "clamp(34px,5.6vw,64px)", letterSpacing: "-.04em" },
  ".guide-cover p": { marginTop: space.inset, fontSize: "clamp(18px,2.1vw,22px)", maxWidth: "50ch", textWrap: "pretty" },
  ".guide-cover .guide-contact": {
    display: "inline-flex", alignItems: "center", gap: space.tight, minHeight: "44px", marginTop: space.item,
    fontWeight: "600", textDecoration: "underline", textUnderlineOffset: "4px", overflowWrap: "anywhere",
  },
  ".guide-owl": { position: "relative", aspectRatio: "1" },
  ".guide-owl::before": artRays,
  ".guide-owl img": { width: "100%", height: "auto", display: "block" },
  ".guide-body": {
    display: "grid", gridTemplateColumns: "minmax(192px,24%) minmax(0,1fr)", gap: "6%",
    paddingBlock: `clamp(${space.roomy},4vw,48px) clamp(60px,8vw,100px)`, alignItems: "start",
  },
  ".guide-body nav": {
    display: "grid", gap: space.detail, position: "sticky", top: "var(--safe-top)",
    borderLeft: edge.tint, paddingLeft: space.card,
  },
  ".guide-body nav a": {
    display: "inline-flex", alignItems: "center", fontSize: "17px", fontWeight: "500",
    minHeight: "44px", color: "var(--colors-muted)",
  },
  ".guide-body nav a:hover": { color: "var(--splash)" },
  ".guide-body article": { lineHeight: "1.55", overflowWrap: "anywhere", textWrap: "pretty", color: "var(--colors-muted)" },
  ".guide-body section": { scrollMarginTop: "var(--safe-top)" },
  ".guide-body section + section": { marginTop: space.block, paddingTop: space.block, borderTop: edge.divider },
  ".guide-body #kontakt": {
    background: "var(--colors-mist)", borderRadius: radius.panel, border: edge.light,
    padding: `clamp(${space.card},3vw,${space.block})`,
  },
  ".guide-body :is(h2,strong,summary)": { color: "var(--colors-ink)" },
  ".guide-body h2": { fontSize: "clamp(26px,3.2vw,36px)", marginBottom: space.inset },
  ".guide-body p + p": { marginTop: space.inset },
  ".guide-body article a": {
    fontWeight: "600", color: "var(--splash)", textDecoration: "underline", textUnderlineOffset: "4px",
  },
  ".guide-body details": {
    background: "white", border: edge.light, borderRadius: radius.field, marginTop: space.item,
  },
  ".guide-body summary": {
    padding: `${space.inset} ${space.card}`, display: "flex", justifyContent: "space-between", alignItems: "center", lineHeight: "1.3",
  },
  ".guide-body summary::after": { color: "var(--splash)" },
  ".guide-body details p": { padding: `0 ${space.card} ${space.card}` },
  "@media (max-width: 820px)": {
    ".guide-page :is(.guide-cover,.guide-body)": { maxWidth: "620px" },
    ".guide-body": { gridTemplateColumns: "minmax(0,1fr)", gap: space.roomy },
    ".guide-body nav": {
      display: "flex", flexWrap: "wrap", position: "static", paddingLeft: "0", borderLeft: "none", gap: space.tight,
    },
    ".guide-body nav a": {
      paddingInline: space.item, border: edge.tint, borderRadius: "2em", background: "#ffffffad", fontSize: "16px",
    },
    ".guide-page .guide-cover": { marginTop: space.tight, gap: space.inset, gridTemplateColumns: "minmax(0,1fr) 24%" },
    ".guide-cover > div:first-child": { display: "contents" },
    ".guide-cover p": { gridColumn: "1 / -1", marginTop: "0" },
    ".guide-cover .guide-contact": { gridColumn: "1 / -1", marginTop: "0", justifySelf: "start" },
    ".guide-cover .guide-owl": { gridArea: "1 / 2", maxWidth: "110px", justifySelf: "end", width: "100%" },
    ".guide-cover h1": { fontSize: "clamp(28px,6.6vw,44px)" },
  },
  "@media (max-width: 440px)": {
    ".guide-page .guide-cover": { padding: space.card, gap: space.item },
    ".guide-page.integritet .guide-cover": { gridTemplateColumns: "minmax(0,1fr) 20%" },
    ".integritet .guide-cover h1": { fontSize: "clamp(23px,6.7vw,29px)" },
    ".guide-body summary": { padding: space.inset },
    ".guide-body details p": { padding: `0 ${space.inset} ${space.inset}` },
  },
});
