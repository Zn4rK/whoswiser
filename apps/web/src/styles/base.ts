import { defineGlobalStyles } from "@pandacss/dev";

export const base = defineGlobalStyles({
  ":root": {
    "--night": "var(--colors-ink)",
    "--dusk": "var(--colors-dusk)",
    "--haze": "var(--colors-haze)",
    "--mist": "var(--colors-mist)",
    "--paper": "var(--colors-paper)",
    "--ink": "var(--colors-ink)",
    "--sun": "var(--colors-sun)",
    "--sun-deep": "#c98a00",
    "--right": "var(--colors-right)",
    "--right-deep": "#0a7d5b",
    "--wrong": "var(--colors-wrong)",
    "--wrong-deep": "#b0213f",
    "--display": "\"Bricolage Grotesque Variable\", \"Arial Narrow\", system-ui, sans-serif",
    "--body": "\"Familjen Grotesk Variable\", system-ui, -apple-system, \"Segoe UI\", sans-serif",
    "--spring": "cubic-bezier(0.2, 1.4, 0.4, 1)",
    "--glide": "cubic-bezier(0.22, 1, 0.36, 1)",
    "--edge": "5px",
    "--gutter": "22px",
    "--safe-top": "max(14px, env(safe-area-inset-top))",
    "--safe-bottom": "max(18px, env(safe-area-inset-bottom))"
  },
  "*, *::before, *::after": {
    boxSizing: "border-box"
  },
  "html, body": {
    height: "100%",
    margin: "0",
    background: "#0d0a24",
    overscrollBehavior: "none"
  },
  body: {
    fontFamily: "var(--body)",
    fontSize: "17px",
    lineHeight: "1.4",
    color: "var(--paper)",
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
    outline: "3px solid var(--sun)",
    outlineOffset: "3px"
  },
  "#app": {
    position: "relative",
    height: "100dvh",
    maxWidth: "460px",
    margin: "0 auto",
    overflow: "hidden",
    background: "var(--night)",
    isolation: "isolate"
  },
  ".screen": {
    position: "absolute",
    inset: "0",
    display: "flex",
    flexDirection: "column",
    padding: "var(--safe-top) var(--gutter) var(--safe-bottom)",
    overflowY: "auto",
    overflowX: "hidden",
    scrollbarWidth: "none",
    background: "var(--night)"
  },
  ".screen::-webkit-scrollbar": {
    display: "none"
  },
  ".display": {
    fontFamily: "var(--display)",
    fontStretch: "78%",
    fontWeight: "800",
    lineHeight: "0.95",
    letterSpacing: "-0.01em"
  },
  ".muted": {
    color: "var(--mist)"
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
    filter: "drop-shadow(0 .3em .3em #2e167933)"
  },
  ".owl i": {
    position: "absolute",
    top: "10%",
    left: "-12%",
    width: "19%",
    height: "24%",
    background: "var(--colors-gold)",
    transform: "rotate(-18deg)",
    clipPath: "polygon(50% 0, 62% 35%, 100% 50%, 62% 64%, 50% 100%, 38% 64%, 0 50%, 38% 35%)"
  },
  ".owl i:nth-of-type(2)": {
    left: "102%",
    top: "-4%",
    transform: "scale(.7) rotate(15deg)",
    background: "var(--colors-mint)"
  },
  ".owl i:last-child": {
    left: "111%",
    top: "20%",
    transform: "scale(.4)",
    background: "var(--colors-cream)"
  },
  "@media (prefers-reduced-motion: no-preference)": {
    ".owl img": {
      animation: "hover-owl 4s ease-in-out infinite"
    },
    ".owl i": {
      animation: "glint 3s ease-in-out infinite"
    },
    ".owl i:nth-of-type(2)": {
      animationDelay: "-1s"
    },
    ".owl i:last-child": {
      animationDelay: "-2s"
    }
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
  ".btn": {
    "--face": "var(--sun)",
    "--side": "var(--sun-deep)",
    "--text": "var(--ink)",
    position: "relative",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "10px",
    width: "100%",
    minHeight: "58px",
    padding: "12px 22px",
    borderRadius: "18px",
    background: "var(--face)",
    color: "var(--text)",
    fontFamily: "var(--display)",
    fontStretch: "84%",
    fontWeight: "700",
    fontSize: "21px",
    boxShadow: "0 var(--edge) 0 var(--side)",
    transform: "translateY(0)",
    transition: "transform 0.32s var(--spring),     box-shadow 0.32s var(--spring),     opacity 0.2s"
  },
  ".btn:active:not(:disabled), .btn.is-pressed": {
    transform: "translateY(var(--edge))",
    boxShadow: "0 0 0 var(--side)",
    transitionDuration: "0.06s"
  },
  ".btn:disabled": {
    opacity: "0.45",
    cursor: "default"
  },
  ".btn--quiet": {
    "--face": "var(--haze)",
    "--side": "#1b1447",
    "--text": "var(--paper)"
  },
  ".btn--paper": {
    "--face": "var(--paper)",
    "--side": "#a59fd0",
    "--text": "var(--ink)"
  },
  ".btn--small": {
    width: "auto",
    minHeight: "42px",
    padding: "6px 16px",
    borderRadius: "14px",
    fontSize: "17px",
    "--edge": "4px"
  },
  ".btn svg": {
    width: "22px",
    height: "22px",
    flex: "none"
  },
  ".text-btn": {
    justifySelf: "center",
    padding: "10px 24px",
    borderRadius: "12px",
    fontWeight: "700",
    fontSize: "18px",
    color: "var(--paper)",
    transition: "transform 0.3s var(--spring)"
  },
  ".text-btn:active": {
    transform: "scale(0.92)"
  },
  ".icon-btn": {
    display: "grid",
    placeItems: "center",
    width: "44px",
    height: "44px",
    margin: "0 -10px",
    borderRadius: "50%",
    color: "inherit",
    transition: "transform 0.3s var(--spring),     background 0.2s"
  },
  ".icon-btn:active": {
    transform: "scale(0.86)",
    background: "rgb(255 255 255 / 0.12)"
  },
  ".icon-btn svg": {
    width: "24px",
    height: "24px"
  },
  ".avatar": {
    "--size": "44px",
    display: "grid",
    placeItems: "center",
    flex: "none",
    width: "var(--size)",
    height: "var(--size)",
    borderRadius: "34% 40% 36% 42%",
    background: "var(--tone, var(--sun))",
    color: "var(--ink)",
    fontFamily: "var(--display)",
    fontWeight: "800",
    fontSize: "calc(var(--size) * 0.48)",
    lineHeight: "1"
  },
  ".avatar--ghost": {
    background: "none",
    border: "2px dashed var(--haze)",
    color: "var(--mist)"
  },
  ".mark": {
    display: "grid",
    placeItems: "center",
    flex: "none",
    width: "26px",
    height: "26px",
    borderRadius: "50%",
    border: "2px solid var(--haze)",
    color: "#fff"
  },
  ".mark svg": {
    width: "14px",
    height: "14px"
  },
  ".mark--right": {
    background: "var(--right)",
    borderColor: "var(--right)"
  },
  ".mark--wrong": {
    background: "var(--wrong)",
    borderColor: "var(--wrong)"
  },
  ".topbar": {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: "44px",
    flex: "none"
  },
  ".sheet-backdrop": {
    position: "absolute",
    inset: "0",
    zIndex: "40",
    background: "rgb(8 5 28 / 0.62)",
    display: "flex",
    alignItems: "flex-end"
  },
  ".sheet": {
    width: "100%",
    padding: "12px var(--gutter) var(--safe-bottom)",
    borderRadius: "30px 30px 0 0",
    background: "var(--dusk)",
    boxShadow: "0 -1px 0 var(--haze)"
  },
  ".sheet-grip": {
    width: "44px",
    height: "5px",
    margin: "0 auto 18px",
    borderRadius: "3px",
    background: "var(--haze)"
  },
  ".toast": {
    position: "absolute",
    left: "50%",
    top: "calc(var(--safe-top) + 52px)",
    zIndex: "60",
    translate: "-50% 0",
    padding: "10px 18px",
    borderRadius: "999px",
    background: "var(--paper)",
    color: "var(--ink)",
    fontWeight: "600",
    whiteSpace: "nowrap",
    pointerEvents: "none"
  },
  ".demo-note": {
    fontSize: "13.5px",
    color: "var(--mist)",
    opacity: "0.85"
  },
  "::view-transition-old(root), ::view-transition-new(root)": {
    animationDuration: "0.38s",
    animationTimingFunction: "var(--glide)"
  },
  "::view-transition-old(root)": {
    animationName: "screen-out"
  },
  "::view-transition-new(root)": {
    animationName: "screen-in"
  },
  "html[data-nav=\"back\"]::view-transition-old(root)": {
    animationName: "screen-out-back"
  },
  "html[data-nav=\"back\"]::view-transition-new(root)": {
    animationName: "screen-in-back"
  },
  "@media (prefers-reduced-motion: reduce)": {
    "*, *::before, *::after": {
      transitionDuration: "0.01ms !important",
      animationDuration: "0.01ms !important"
    }
  }
});
