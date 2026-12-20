import { defineKeyframes, defineTokens } from "@pandacss/dev";

export const colors = defineTokens.colors({
  gold: { value: "#ffcf4a" },
  cream: { value: "#fff9ef" },
  mint: { value: "#56e7bc" },
  violet: { value: "#6540e8" },
  coral: { value: "#ff9783" },
  lilac: { value: "#c3a2ff" },
  ink: { value: "#251941" },
  muted: { value: "#554878" }
});

// Shared four-point rhythm. Keep the roles in sync with the native layouts.
export const spacing = defineTokens.spacing({
  detail: { value: "4px" },
  tight: { value: "8px" },
  item: { value: "12px" },
  inset: { value: "16px" },
  card: { value: "20px" },
  roomy: { value: "24px" },
  block: { value: "32px" },
  wide: { value: "40px" },
});

export const space = {
  detail: "var(--spacing-detail)",
  tight: "var(--spacing-tight)",
  item: "var(--spacing-item)",
  inset: "var(--spacing-inset)",
  card: "var(--spacing-card)",
  section: "var(--spacing-card)",
  roomy: "var(--spacing-roomy)",
  block: "var(--spacing-block)",
  wide: "var(--spacing-wide)",
  gutter: "max(var(--spacing-card), env(safe-area-inset-left), env(safe-area-inset-right))",
} as const;

// Use the same steps on a large display, scaling with fitTV and its local type.
export const tvSpacing = {
  "--spacing-detail": ".25em",
  "--spacing-tight": ".5em",
  "--spacing-item": ".75em",
  "--spacing-inset": "1em",
  "--spacing-card": "1.25em",
  "--spacing-roomy": "1.5em",
  "--spacing-block": "2em",
  "--spacing-wide": "2.5em",
} as const;

export const golden = {
  color: "var(--colors-ink)",
  background: "linear-gradient(#ffe785, #ffcb3e 74%, #ffbd2c)",
  boxShadow: "inset 0 .12em #fff7b0, 0 .2em #dd821b, 0 .35em .6em #d6751833",
} as const;

// Use display type sparingly. Prompts, controls and answers share the reading face.
export const typography = {
  hero: { fontFamily: "var(--display)", fontWeight: "780", letterSpacing: "-.04em", lineHeight: "1.04" },
  topic: { fontFamily: "var(--display)", fontWeight: "700", letterSpacing: "-.015em", lineHeight: "1.15" },
  number: { fontFamily: "var(--display)", fontWeight: "700", fontVariantNumeric: "tabular-nums", lineHeight: "1" },
  heading: { fontFamily: "var(--body)", fontWeight: "600", letterSpacing: "-.025em", lineHeight: "1.14" },
  prompt: { fontFamily: "var(--body)", fontWeight: "600", letterSpacing: "-.015em", lineHeight: "1.2" },
  action: { fontFamily: "var(--body)", fontWeight: "600", letterSpacing: "0", lineHeight: "1.2" },
  answer: { fontFamily: "var(--body)", fontWeight: "500", letterSpacing: "0", lineHeight: "1.2" },
  label: { fontFamily: "var(--body)", fontWeight: "500", lineHeight: "1.25" },
  body: { fontFamily: "var(--body)", fontWeight: "400", lineHeight: "1.45" },
} as const;

export const primaryAction = {
  ...golden,
  ...typography.action,
  borderRadius: "1em",
  minHeight: "48px",
  marginBottom: space.detail,
} as const;

export const keyframes = defineKeyframes({
  "tile-jump": { to: { transform: "translateY(-11%) rotate(calc(var(--tilt) + 7deg))" } },
  "hover-owl": {
    "50%": {
      transform: "translateY(-4%) rotate(3deg)"
    }
  },
  glint: {
    "35%": {
      scale: ".58",
      rotate: "-22deg"
    },
    "60%": {
      scale: "1.07"
    }
  },
  "sofa-sway": {
    from: { transform: "translate3d(-9%, -11%, 0) rotate(-8deg)" },
    to: { transform: "translate3d(9%, 11%, 0) rotate(9deg)" }
  },
  "sofa-drift": {
    from: {
      transform: "translate(-32%, -22%)"
    },
    to: {
      transform: "translate(32%, 20%)"
    }
  },
  "sofa-in": {
    from: {
      opacity: ".6",
      transform: "translateY(.4em)"
    }
  },
  "sofa-deal": {
    from: {
      transform: "translateY(.32em) scale(.98)"
    }
  },
  "sofa-turn": {
    from: {
      transform: "rotate(-8deg) scale(.78)"
    }
  },
  "sofa-pulse": {
    "15%": {
      transform: "scale(1.09)"
    }
  }
});
