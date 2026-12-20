import { defineGlobalStyles } from "@pandacss/dev";
import { space } from "./theme";

export const community = defineGlobalStyles({
  ".community .rules-intro": {
    display: "grid", alignItems: "center", gridTemplateColumns: "minmax(0, 1fr) 32%",
    gap: "6%", maxWidth: "900px", paddingBlock: `clamp(${space.roomy}, 4vw, 56px)`,
  },
  ".community h1": { fontSize: "clamp(38px, 6vw, 68px)" },
  ".community .rules-intro p": {
    maxWidth: "50ch", marginTop: space.inset, textWrap: "pretty", fontWeight: "500",
    fontSize: "clamp(18px, 2vw, 21px)",
  },
  ".community .show-tv svg": { transform: "rotate(90deg)" },
  ".community article": {
    maxWidth: "740px", borderTop: "2px solid #E9E2FF", paddingBlock: `${space.wide} clamp(48px, 6vw, 88px)`,
    color: "var(--colors-muted)", textWrap: "pretty", lineHeight: "1.5", overflowWrap: "anywhere",
  },
  ".community article :is(h2,h3,strong)": { color: "var(--colors-ink)" },
  ".community article h2": { fontSize: "clamp(30px, 4vw, 42px)", marginBottom: space.roomy },
  ".community article h3": { fontSize: "clamp(21px, 3vw, 25px)", letterSpacing: "-.025em", marginBottom: space.tight },
  ".community ul": { listStyle: "none", padding: "0", marginBlock: `0 ${space.roomy}`, display: "grid", gap: space.roomy },
  ".community li": { display: "grid", gridTemplateColumns: "auto 1fr", gap: space.inset },
  ".community li > span": {
    display: "grid", placeItems: "center", alignSelf: "start", width: "clamp(42px, 7vw, 54px)", aspectRatio: "1",
    background: "#E9E2FF", color: "#5421ae", borderRadius: "27%", transform: "rotate(-6deg)",
  },
  ".community li:nth-child(2) > span": { background: "#D4F5E9", color: "#075a49", transform: "rotate(5deg)" },
  ".community li:nth-child(3) > span": { background: "#FFEEBB", color: "#813914" },
  ".community li svg": { width: "58%", height: "58%" },
  ".community .rules-limit": {
    borderTop: "2px solid #eae5f5", paddingTop: space.card, fontSize: "16px",
  },
  ".community section": { marginTop: space.wide, scrollMarginTop: "var(--safe-top)" },
  ".community section p + p": { marginTop: space.inset },
  ".community #anmal": {
    padding: `clamp(${space.card}, 5vw, ${space.wide})`, background: "#E9E2FF", borderRadius: "28px",
  },
  ".community #anmal .open-app": {
    marginBottom: space.detail,
    "@media (hover: hover) and (pointer: fine) and (min-width: 821px)": { display: "none" },
  },
  ".community #sparas a": { color: "var(--splash)", fontWeight: "700", textDecoration: "underline", textUnderlineOffset: "4px" },
  "@media (max-width: 700px)": {
    ".community .rules-intro": { gridTemplateColumns: "1fr", gap: space.inset, paddingTop: space.tight, textAlign: "center" },
    ".community .rules-intro .playroom": { width: "min(38vw, 166px)", order: "-1", justifySelf: "center" },
    ".community .rules-intro p": { marginInline: "auto" },
    ".community li": { gap: space.item },
  },
});
