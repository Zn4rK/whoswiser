import { defineGlobalStyles } from "@pandacss/dev";

export const base = defineGlobalStyles({
  ":root": {
    "--display": "\"Bricolage Grotesque Variable\", \"Arial Narrow\", system-ui, sans-serif",
    "--body": "\"Familjen Grotesk Variable\", system-ui, -apple-system, \"Segoe UI\", sans-serif",
    "--spring": "cubic-bezier(0.2, 1.4, 0.4, 1)",
    "--glide": "cubic-bezier(0.22, 1, 0.36, 1)",
    "--safe-top": "max(14px, env(safe-area-inset-top))",
    "--safe-bottom": "max(18px, env(safe-area-inset-bottom))"
  },
  "*, *::before, *::after": {
    boxSizing: "border-box"
  },
  "html, body": {
    height: "100%",
    margin: "0",
    background: "var(--colors-ink)",
    overscrollBehavior: "none"
  },
  body: {
    fontFamily: "var(--body)",
    fontSize: "17px",
    lineHeight: "1.4",
    color: "var(--colors-cream)",
    WebkitFontSmoothing: "antialiased",
    WebkitTapHighlightColor: "transparent",
    touchAction: "manipulation"
  },
  "h1, h2, h3, p": {
    margin: "0"
  },
  "button, input": {
    font: "inherit",
    color: "inherit"
  },
  button: {
    border: "0",
    background: "none",
    padding: "0",
    cursor: "pointer",
    userSelect: "none",
    WebkitUserSelect: "none"
  },
  ":focus-visible": {
    outline: "3px solid var(--colors-gold)",
    outlineOffset: "3px"
  },
  "#app": {
    position: "relative",
    minHeight: "100dvh",
    isolation: "isolate"
  },
  ".wordmark": {
    font: "1000 1em/1.12 Wiser, var(--display)",
    whiteSpace: "nowrap",
    letterSpacing: "-.055em"
  },
  ".wordmark span": {
    color: "var(--accent, #ffe05b)"
  },
  ".owl": {
    display: "block",
    position: "relative",
    isolation: "isolate",
    aspectRatio: "1",
    pointerEvents: "none"
  },
  ".owl img": {
    width: "100%",
    height: "100%",
    objectFit: "contain",
    display: "block",
    filter: "drop-shadow(0 .3em .3em #2e167933)",
    "@media (prefers-reduced-motion: no-preference)": { animation: "hover-owl 4s ease-in-out infinite" }
  },
  ".owl i": {
    position: "absolute",
    top: "10%",
    left: "-12%",
    width: "19%",
    height: "24%",
    background: "var(--colors-gold)",
    "@media (prefers-reduced-motion: no-preference)": { animation: "glint 3s ease-in-out infinite" },
    transform: "rotate(-18deg)",
    clipPath: "polygon(50% 0, 62% 35%, 100% 50%, 62% 64%, 50% 100%, 38% 64%, 0 50%, 38% 35%)"
  },
  ".owl i:nth-of-type(2)": {
    left: "102%",
    top: "-4%",
    transform: "scale(.7) rotate(15deg)",
    background: "var(--colors-mint)",
    animationDelay: "-1s"
  },
  ".owl i:last-child": {
    left: "111%",
    top: "20%",
    transform: "scale(.4)",
    background: "var(--colors-cream)",
    animationDelay: "-2s"
  },
  ".subject-icon": {
    display: "inline-grid",
    placeItems: "center",
    flex: "none",
    height: "1.28em",
    width: "1.28em",
    verticalAlign: "middle",
    pointerEvents: "none"
  },
  ".subject-icon svg": {
    width: "100%",
    height: "100%"
  },
  "@media (prefers-reduced-motion: reduce)": {
    "*, *::before, *::after": {
      transition: "none !important",
      animation: "none !important"
    }
  }
});
