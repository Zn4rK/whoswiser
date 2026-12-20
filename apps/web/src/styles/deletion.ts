import { defineGlobalStyles } from "@pandacss/dev";
import { space } from "./theme";

export const deletion = defineGlobalStyles({
  ".deletion": {
    display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
    minHeight: "100dvh", gap: space.block, paddingInline: space.gutter,
    paddingBlock: `max(${space.block}, var(--safe-top)) max(${space.block}, var(--safe-bottom))`,
    background: "radial-gradient(ellipse at center, #ffffffa8, transparent 70%), var(--sky) center / cover no-repeat, #bde1ff",
    textAlign: "center", textWrap: "pretty", color: "var(--colors-muted)", fontSize: "18px",
  },
  ".deletion .wordmark": { width: "clamp(212px, 64vw, 270px)" },
  ".deletion section": {
    display: "flex", flexDirection: "column", alignItems: "center", gap: space.section,
    width: "min(100%, 490px)", padding: `clamp(${space.card}, 6vw, ${space.wide})`, borderRadius: "32px",
    background: "white", boxShadow: "0 12px 40px #54358a14",
  },
  ".deletion :is(h1,h2)": {
    fontFamily: "var(--display)", fontWeight: "900", lineHeight: "1.1", letterSpacing: "-.035em",
    textWrap: "balance", color: "var(--colors-ink)",
  },
  ".deletion h1": { fontSize: "clamp(28px, 7vw, 38px)" },
  ".deletion h2": { fontSize: "21px", marginBottom: space.tight, fontWeight: "800" },
  ".deletion a": { color: "var(--colors-violet)", fontWeight: "700", textUnderlineOffset: "4px" },
  ".deletion :focus-visible": { outlineColor: "var(--colors-violet)" },
  ".deletion-actions": { display: "grid", gap: space.item, width: "min(100%, 328px)" },
  ".deletion button": {
    minHeight: "52px", display: "flex", alignItems: "center", justifyContent: "center",
    gap: space.item, paddingInline: space.item, fontWeight: "700", borderRadius: "16px",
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
  ".deletion .deletion-confirm": { background: "#ae1d42", color: "white" },
  ".deletion .deletion-cancel": { background: "#f0ebff", color: "var(--colors-ink)" },
  ".deletion :is([role=alert], .deletion-note, aside)": {
    padding: space.inset, borderRadius: "20px", background: "#f3f0ff", fontSize: "16px", width: "100%",
  },
  ".deletion [role=alert]": { background: "#ffeff2", color: "#871843" },
  ".deletion-details": { fontSize: "16px" },
  ".deletion-details strong": { color: "var(--colors-ink)" },
});
