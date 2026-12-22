import { defineGlobalStyles } from "@pandacss/dev";
import { edge, lip, radius, space, typography } from "./theme";

export const deletion = defineGlobalStyles({
  ".deletion": {
    display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
    minHeight: "100dvh", gap: space.block, paddingInline: space.gutter,
    paddingBlock: `max(${space.block}, var(--safe-top)) max(${space.block}, var(--safe-bottom))`,
    background: "var(--background)",
    textAlign: "center", textWrap: "pretty", color: "var(--colors-muted)", fontSize: "18px",
  },
  ".deletion .wordmark": { width: "clamp(212px, 64vw, 270px)" },
  ".deletion section": {
    display: "flex", flexDirection: "column", alignItems: "center", gap: space.section,
    width: "min(100%, 490px)", padding: `clamp(${space.card}, 6vw, ${space.wide})`, borderRadius: radius.panel,
    background: "white", border: edge.light, boxShadow: lip,
  },
  ".deletion :is(h1,h2)": {
    ...typography.heading,
    textWrap: "balance", color: "var(--colors-ink)",
  },
  ".deletion h1": { fontSize: "clamp(28px, 7vw, 38px)" },
  ".deletion h2": { fontSize: "21px", marginBottom: space.tight },
  ".deletion a": { color: "var(--colors-accent)", fontWeight: "600", textUnderlineOffset: "4px" },
  ".deletion :focus-visible": { outlineColor: "var(--colors-accent)" },
  ".deletion-actions": { display: "grid", gap: space.item, width: "min(100%, 328px)" },
  ".deletion button": {
    minHeight: "52px", display: "flex", alignItems: "center", justifyContent: "center",
    gap: space.item, paddingInline: space.item, fontWeight: "600", borderRadius: "999px",
    transition: "transform .16s var(--glide), opacity .16s",
  },
  ".deletion button:disabled": { cursor: "progress", opacity: ".64" },
  ".deletion button:enabled:active": { transform: "scale(.98)" },
  ".deletion button:enabled:hover": { opacity: ".88" },
  ".deletion .deletion-google": {
    background: "white", color: "#1f1f1f", border: "1px solid #747775",
    font: '500 16px "Google Sans", Arial, sans-serif',
  },
  ".deletion .deletion-apple": { background: "black", color: "white", font: "500 18px system-ui, sans-serif" },
  ".deletion-apple img": { marginInline: "-10px -8px" },
  ".deletion .deletion-confirm": { background: "#ae1d42", color: "white", border: edge.tint },
  ".deletion .deletion-cancel": { background: "var(--colors-mist)", color: "var(--colors-ink)", border: edge.light },
  ".deletion :is([role=alert], .deletion-note, aside)": {
    padding: space.inset, borderRadius: radius.field, border: edge.tint, background: "var(--colors-mist)", fontSize: "16px", width: "100%",
  },
  ".deletion [role=alert]": { background: "#FFE5D4", color: "#871843" },
  ".deletion-details": { fontSize: "16px" },
  ".deletion nav": { display: "flex", flexWrap: "wrap", justifyContent: "center", columnGap: space.roomy },
  ".deletion nav a": { paddingBlock: space.item },
  ".deletion nav a:first-child": { width: "100%" },
  ".deletion-details strong": { color: "var(--colors-ink)" },
});
