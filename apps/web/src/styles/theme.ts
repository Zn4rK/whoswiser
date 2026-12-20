import { defineKeyframes, defineTokens } from "@pandacss/dev";

export const colors = defineTokens.colors({
  gold: { value: "#ffcf4a" },
  cream: { value: "#fff9ef" },
  mint: { value: "#56e7bc" },
  violet: { value: "#6340df" },
  coral: { value: "#ff9783" },
  lilac: { value: "#c3a2ff" },
  ink: { value: "#251948" },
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

export const primaryAction = {
  ...golden,
  fontFamily: "var(--display)",
  fontWeight: "1000",
  lineHeight: "1.1",
  letterSpacing: "-.025em",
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
  // The sky extends 4% past the viewport on each edge. Leave enough bleed at both ends.
  "sofa-sky": {
    from: { transform: "translate3d(-3.5%, .9%, 0) scale(1.08)" },
    to: { transform: "translate3d(3.5%, -.9%, 0) scale(1.08)" }
  },
  "sofa-spark": {
    "0%": { opacity: "0", transform: "translate3d(-35%, 4vh, 0) rotate(-18deg) scale(.5)" },
    "28%": { opacity: ".9" },
    "54%": { transform: "translate3d(30%, -1vh, 0) rotate(6deg) scale(1)" },
    "70%": { opacity: ".82" },
    "100%": { opacity: "0", transform: "translate3d(55%, -6vh, 0) rotate(24deg) scale(.48)" }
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
