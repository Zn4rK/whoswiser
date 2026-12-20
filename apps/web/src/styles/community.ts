import { defineGlobalStyles } from "@pandacss/dev";
import { artRays, edge, panels, radius, raised, space } from "./theme";

export const community = defineGlobalStyles({
  ".community .rules-intro": {
    display: "grid", alignItems: "center", gridTemplateColumns: "minmax(0, 1fr) 32%",
    ...panels.friends, boxShadow: raised, isolation: "isolate", overflow: "clip",
    borderRadius: radius.panel, gap: "4%", maxWidth: "900px",
    padding: `clamp(${space.card}, 4vw, 48px)`, marginBlock: `${space.inset} ${space.block}`,
  },
  ".community .rules-intro .playroom::before": artRays,
  ".community h1": { fontSize: "clamp(30px, 5vw, 56px)" },
  ".community .rules-intro p": {
    maxWidth: "50ch", marginTop: space.inset, textWrap: "pretty", fontWeight: "400",
    fontSize: "clamp(18px, 2vw, 21px)",
  },
  ".community .show-tv svg": { transform: "rotate(90deg)" },
  ".community article": {
    maxWidth: "740px", paddingBlock: `${space.item} clamp(48px, 6vw, 88px)`,
    color: "var(--colors-muted)", textWrap: "pretty", lineHeight: "1.5", overflowWrap: "anywhere",
  },
  ".community article :is(h2,h3,strong)": { color: "var(--colors-ink)" },
  ".community article h2": { fontSize: "clamp(30px, 4vw, 42px)", marginBottom: space.roomy },
  ".community article h3": { fontSize: "clamp(21px, 3vw, 25px)", letterSpacing: "-.025em", marginBottom: space.tight },
  ".community ul": { listStyle: "none", padding: "0", marginBlock: `0 ${space.roomy}`, display: "grid", gap: space.roomy },
  ".community li": { display: "grid", gridTemplateColumns: "auto 1fr", gap: space.inset },
  ".community li > span": {
    display: "grid", placeItems: "center", alignSelf: "start", width: "clamp(42px, 7vw, 54px)", aspectRatio: "1",
    background: "var(--colors-mist)", color: "var(--colors-accent)", borderRadius: radius.field, border: edge.tint, transform: "rotate(-6deg)",
  },
  ".community li:nth-child(2) > span": { background: "var(--colors-mint)", color: "#075a49", transform: "rotate(5deg)" },
  ".community li:nth-child(3) > span": { background: "var(--colors-butter)", color: "#813914" },
  ".community li svg": { width: "58%", height: "58%" },
  ".community .rules-limit": {
    borderTop: edge.divider, paddingTop: space.card, fontSize: "16px",
  },
  ".community section": { marginTop: space.wide, scrollMarginTop: "var(--safe-top)" },
  ".community section p + p": { marginTop: space.inset },
  ".community #anmal": {
    padding: `clamp(${space.card}, 5vw, ${space.wide})`, background: "var(--colors-mist)", borderRadius: radius.panel, border: edge.light,
  },
  ".community #anmal .open-app": {
    marginBottom: space.detail,
    "@media (hover: hover) and (pointer: fine) and (min-width: 821px)": { display: "none" },
  },
  ".community #sparas a": { color: "var(--splash)", fontWeight: "600", textDecoration: "underline", textUnderlineOffset: "4px" },
  "@media (max-width: 700px)": {
    ".community .rules-intro": { gridTemplateColumns: "minmax(0, 1fr) 30%", gap: space.tight, marginTop: space.tight },
    ".community .rules-intro > div:first-child": { display: "contents" },
    ".community .rules-intro .playroom": { gridArea: "1 / 2" },
    ".community .rules-intro p": { gridColumn: "1 / -1", marginTop: space.tight },
    ".community li": { gap: space.item },
  },
});
