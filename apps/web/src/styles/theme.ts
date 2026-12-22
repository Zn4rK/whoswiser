import { defineKeyframes, defineTokens } from "@pandacss/dev";

export const colors = defineTokens.colors({
  gold: { value: "#ffda68" },
  canvas: { value: "#fffaf5" },
  apricot: { value: "#ffd276" },
  pink: { value: "#f9c9cf" },
  mint: { value: "#b6e5dc" },
  accent: { value: "#7634a6" },
  coral: { value: "#ffb6ad" },
  correct: { value: "#e2f1cb" },
  incorrect: { value: "#fbdbd6" },
  lilac: { value: "#ddc5fb" },
  mist: { value: "#f3eaf9" },
  butter: { value: "#fff0bd" },
  edge: { value: "#f0e7e5" },
  rim: { value: "#29183722" },
  ink: { value: "#291837" },
  muted: { value: "#68556d" }
});

// Keep the centre of the rays away from body copy.
export const rays = (origin: string, light = "#ffffff33") =>
  `repeating-conic-gradient(from 6deg at ${origin}, ${light} 0deg 9deg, transparent 9.2deg 19.8deg, ${light} 20deg)`;

// Feedback uses its own colours, separate from player names and votes.
export const answerFeedback = {
  picked: {
    background: "linear-gradient(90deg, #faf5ff, #ebd9fc)",
    borderColor: "#b788d8", boxShadow: "0 max(2px, .07em) 0 #a06ac9",
    "--badge": "var(--colors-accent)",
  },
  right: {
    background: "linear-gradient(90deg, #f3fae4, #d9eeb9)",
    borderColor: "#aecf87", boxShadow: "0 max(2px, .07em) 0 #91b46b",
    "--badge": "#416d1e",
  },
  wrong: {
    background: "linear-gradient(90deg, #fff0ea, #fad1cd)",
    borderColor: "#ecb7b3", boxShadow: "0 max(2px, .07em) 0 #d99296",
    "--badge": "#ab3052",
  },
} as const;

export const panels = {
  sofa: { backgroundImage: "linear-gradient(135deg, #ffe7de, #f6c6c1)", "--relief": "#dba6a1" },
  duel: { backgroundImage: "linear-gradient(135deg, #dff3ee, #addbd6)", "--relief": "#82bcb5" },
  friends: { backgroundImage: "linear-gradient(135deg, #f1e3ff, #d5b3fb)", "--relief": "#ad83d6" },
} as const;

export const artRays = {
  content: '""', position: "absolute", inset: "-80%", backgroundImage: rays("50% 50%"), zIndex: "-1",
  maskImage: "radial-gradient(circle, black 12%, transparent 62%)",
} as const;

export const sunshine = "linear-gradient(135deg, #ffe896, #ffb958)";
export const raised = "inset 0 0 0 max(1.5px, .055em) #ffffff73, 0 max(3px, .1em) 0 var(--relief, #df8b37)";
export const lip = "0 max(1px, .04em) 0 #eadbe0";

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
  section: "var(--spacing-inset)",
  roomy: "var(--spacing-roomy)",
  block: "var(--spacing-block)",
  wide: "var(--spacing-wide)",
  gutter: "max(var(--gutter), env(safe-area-inset-left), env(safe-area-inset-right))",
} as const;

// Keep the same edge and corner hierarchy as the native panels, actions and fields.
export const radius = {
  panel: "calc(var(--spacing-card) + var(--spacing-detail) * 1.5)",
  action: "calc(var(--spacing-inset) + var(--spacing-detail) / 2)",
  field: space.inset,
} as const;

export const edge = {
  light: "var(--stroke) solid var(--colors-edge)",
  tint: "var(--stroke) solid var(--colors-rim)",
  divider: "1px solid var(--colors-edge)",
} as const;

// Use the same steps on a large display, scaling with fitTV and its local type.
export const tvSpacing = {
  "--stroke": "max(1.5px, .075em)",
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
  background: "var(--colors-gold)",
  border: edge.tint,
} as const;

// Use display type sparingly. Prompts, controls and answers share the reading face.
export const typography = {
  hero: { fontFamily: "var(--display)", fontWeight: "700", letterSpacing: "-.04em", lineHeight: "1.04" },
  topic: { fontFamily: "var(--display)", fontWeight: "700", letterSpacing: "-.015em", lineHeight: "1.15" },
  number: { fontFamily: "var(--display)", fontWeight: "700", fontVariantNumeric: "tabular-nums", lineHeight: "1" },
  heading: { fontFamily: "var(--body)", fontWeight: "700", letterSpacing: "-.025em", lineHeight: "1.14" },
  prompt: { fontFamily: "var(--body)", fontWeight: "625", letterSpacing: "-.015em", lineHeight: "1.2" },
  action: { fontFamily: "var(--body)", fontWeight: "600", letterSpacing: "0", lineHeight: "1.2" },
  answer: { fontFamily: "var(--body)", fontWeight: "500", letterSpacing: "0", lineHeight: "1.2" },
  label: { fontFamily: "var(--body)", fontWeight: "500", lineHeight: "1.25" },
  body: { fontFamily: "var(--body)", fontWeight: "400", lineHeight: "1.45" },
} as const;

export const primaryAction = {
  ...typography.action,
  background: "var(--colors-ink)",
  color: "white",
  borderRadius: "999px",
  minHeight: "48px",
} as const;

export const keyframes = defineKeyframes({
  "clock-pulse": {
    from: { transform: "scale(.98)", opacity: ".5" },
    "72%, 100%": { transform: "scale(1.21)", opacity: "0" },
  },
  "podium-rise": {
    from: { transform: "translateY(1em)", opacity: "0" },
    "72%": { transform: "translateY(-.1em)", opacity: "1" },
  },
  // Keep the tap target under the verdict as the timer and explanation open above it.
  "answer-note": {
    from: { gridTemplateRows: "0fr", opacity: "0" },
    to: { gridTemplateRows: "1fr", opacity: "1" },
  },
  "answer-hit": {
    "0%": { transform: "scale(.86)" },
    "30%": { transform: "scale(1.22) rotate(-10deg)" },
    "55%": { transform: "scale(.91) rotate(4deg)" },
    "78%": { transform: "scale(1.04)" }
  },
  "answer-flash": {
    "0%": { opacity: "0", transform: "scale(.6)" },
    "24%": { opacity: "1", transform: "scale(1)" },
    "100%": { opacity: "0", transform: "scale(1.38)" }
  },
  "answer-miss": {
    "25%": { transform: "translateX(-12%) rotate(16deg)" },
    "50%": { transform: "translateX(6%) rotate(-7deg)" },
    "75%": { transform: "translateX(-3%) rotate(3deg)" }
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
  "sofa-drift": {
    "0%, 100%": { transform: "translate(-18%, 0%) scale(1.42)" },
    "25%": { transform: "translate(0%, -18%) scale(1.42)" },
    "50%": { transform: "translate(18%, 0%) scale(1.42)" },
    "75%": { transform: "translate(0%, 18%) scale(1.42)" }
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
