import { defineGlobalStyles } from "@pandacss/dev";
import { edge, lip, radius, space, typography } from "./theme";

export const ballot = defineGlobalStyles({
  // TV and phone keep the same panel and use the exact same resting poses.
  ".sofa-poll, .sofa-voted": {
    display: "grid", width: "100%", gap: space.tight, background: "var(--colors-mist)",
    border: edge.light, borderRadius: radius.action, padding: `${space.tight} ${space.item}`,
    overflowWrap: "anywhere", textWrap: "balance",
  },
  ".sofa-poll > div, .sofa-voted strong": {
    ...typography.heading, display: "flex", alignItems: "center", justifyContent: "center",
    color: "var(--colors-accent)", gap: space.tight, "--subject-size": "1.625em",
  },
  ".sofa-poll strong": { fontWeight: "inherit" },
  ".sofa-poll > span": { ...typography.label, fontSize: ".9em", textAlign: "center" },
  ".sofa-voted": { padding: space.item },
  ".sofa-voted strong svg, .sofa-poll > div > svg": { width: "1.15em", height: "1.15em", flex: "none" },
  ".sofa-voted div": { display: "flex", flexWrap: "wrap", justifyContent: "center", gap: space.tight },
  ".sofa-voted div > span": {
    ...typography.label, display: "inline-flex", alignItems: "center", gap: space.tight,
    fontSize: ".9em", maxWidth: "100%", padding: `${space.detail} ${space.item}`, minHeight: "2.4em",
    background: "white", borderRadius: radius.field,
  },

  // The title and action stay in view. Only the middle of the sheet scrolls.
  ".sofa dialog.sofa-ballot": {
    "--available": "var(--ballot-height, 100dvh)",
    marginInline: "auto", marginBlock: "0", insetInline: "0", bottom: "auto",
    top: "calc(var(--ballot-top, 0px) + max(12px, var(--available) / 2 - 27em))",
    width: "min(100%, 32em)", maxWidth: "100%",
    height: "min(var(--available) - 24px, 54em)", maxHeight: "none", overflow: "hidden",
    background: "var(--background)",
  },
  ".sofa-ballot form": {
    display: "grid", height: "100%", gridTemplateRows: "auto minmax(0, 1fr) auto",
    gridTemplateColumns: "minmax(0, 1fr)",
  },
  ".sofa-ballot header": {
    display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: space.tight,
    padding: `${space.tight} ${space.gutter}`,
  },
  ".sofa-ballot header h2": { fontSize: "20px" },
  ".sofa .sofa-ballot header .sofa-link": { ...typography.label, fontSize: "17px", justifySelf: "start" },
  ".sofa .sofa-ballot header .sofa-link:last-child": { justifySelf: "end" },
  ".sofa-save": {
    padding: `${space.item} ${space.gutter} max(${space.item}, env(safe-area-inset-bottom))`,
    background: "var(--colors-canvas)", borderTop: edge.divider,
  },
  ".sofa-save .sofa-cta, .sofa-custom button": {
    display: "flex", alignItems: "center", justifyContent: "center", gap: space.tight,
  },
  ".sofa-save .sofa-cta": { width: "100%", fontSize: "18px" },
  ".sofa-save svg, .sofa-custom svg": { width: "1.2em", height: "1.2em", flex: "none" },
  ".sofa-vote-body": {
    overflow: "auto", overscrollBehavior: "contain", textAlign: "left", scrollPaddingBlock: space.item,
    padding: `${space.item} ${space.gutter} ${space.card}`,
  },
  ".sofa-vote-body h3": { ...typography.heading, marginTop: space.inset, fontSize: "21px" },
  ".sofa-vote-body p": { marginTop: space.detail, fontSize: "15px", color: "var(--colors-muted)" },
  ".sofa-vote-body .feature-heading": {
    gridTemplateColumns: "minmax(0, 1fr) clamp(56px, 20vw, 82px)", padding: "var(--gutter)",
  },
  ".sofa-vote-body .feature-heading h3": { marginTop: "0", fontSize: "clamp(20px, 6.1vw, 26px)" },
  ".sofa-vote-body .feature-heading p": { color: "inherit", fontSize: "16px", textWrap: "pretty" },
  ".sofa-vote-body .feature-heading > .piece": { width: "100%" },
  ".sofa-counts, .sofa-categories": { display: "grid", marginTop: space.inset },
  ".sofa-counts": { gridAutoColumns: "minmax(0, 1fr)", gridAutoFlow: "column", gap: space.tight },
  ".sofa-counts button, .sofa-categories button": {
    background: "white", border: edge.light, borderRadius: radius.action, boxShadow: lip,
  },
  ".sofa-vote-body button:enabled:active": { transform: "scale(.98)" },
  ".sofa-counts button": { ...typography.heading, minHeight: "48px", borderRadius: "2em", fontSize: "18px" },
  ".sofa-counts button[aria-pressed=true], .sofa-categories button[aria-pressed=true]": {
    background: "var(--colors-pink)", borderColor: "var(--colors-ink)",
    boxShadow: "inset 0 0 0 1px var(--colors-ink)",
  },
  ".sofa-custom, .sofa-subjects": {
    display: "flex", justifyContent: "space-between", alignItems: "center", gap: space.tight,
  },
  ".sofa-custom": { marginTop: space.tight },
  ".sofa-custom button": { ...typography.label, minHeight: "48px", color: "var(--colors-accent)", fontSize: "16px" },
  ".sofa-custom input": {
    ...typography.label, fontSize: "18px", minHeight: "44px", textAlign: "center", width: "min(42%, 100px)",
    background: "white", border: edge.light, borderRadius: radius.field,
  },
  ".sofa-custom input::placeholder": { color: "var(--colors-muted)", fontSize: "15px" },
  ".sofa-custom button[aria-pressed=false] + input:not(:focus)": {
    background: "transparent", borderColor: "transparent", textAlign: "right",
  },
  ".sofa-vote-body #count-error": { color: "#ab3052", fontSize: "14px" },
  ".sofa-subjects span": {
    ...typography.label, color: "var(--colors-accent)", fontVariantNumeric: "tabular-nums", fontSize: "15px",
  },
  ".sofa-categories": { gap: space.item, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 132px), 1fr))" },
  ".sofa-categories button": {
    ...typography.label, position: "relative", display: "flex", flexDirection: "column",
    alignItems: "start", textAlign: "left", textWrap: "pretty", overflowWrap: "anywhere",
    padding: `${space.item} ${space.inset}`, minHeight: "112px", gap: space.tight,
    fontSize: "16px", "--subject-size": "38px",
  },
  ".sofa-categories button:disabled": { cursor: "default", opacity: ".48" },
  ".sofa-check": {
    position: "absolute", top: space.card, right: space.inset, width: "20px", height: "20px",
    display: "grid", placeItems: "center", borderRadius: "50%", background: "var(--colors-accent)", color: "white",
  },
  ".sofa-check svg": { width: "16px", height: "16px" },
  "@media (max-width: 560px), (max-height: 480px)": {
    ".sofa dialog.sofa-ballot": {
      top: "var(--ballot-top, 0px)", height: "var(--available)", borderRadius: "0", border: "none",
    },
    ".sofa-ballot header": { paddingTop: `max(${space.tight}, env(safe-area-inset-top))` },
  },
  "@media (max-height: 480px)": {
    ".sofa-ballot header": { paddingBlock: "max(2px, env(safe-area-inset-top)) 2px" },
    ".sofa-save": { paddingBlock: `${space.detail} max(${space.detail}, env(safe-area-inset-bottom))` },
    ".sofa-vote-body": { paddingTop: space.detail },
    ".sofa-vote-body .feature-heading": { padding: `${space.tight} ${space.inset}`, gridTemplateColumns: "minmax(0, 1fr) 52px" },
    ".sofa-vote-body .feature-heading h3": { fontSize: "20px" },
    ".sofa-vote-body .feature-heading p": { fontSize: "15px" },
    ".sofa-counts, .sofa-categories, .sofa-vote-body h3": { marginTop: space.tight },
  },
  "@media (max-width: 360px)": {
    ".sofa-categories button": { paddingInline: space.item, fontSize: "15px" },
  },
  "@media (hover: hover) and (pointer: fine)": {
    ".sofa-vote-body button[aria-pressed=false]:enabled:hover": { backgroundColor: "var(--colors-canvas)" },
  },
});
