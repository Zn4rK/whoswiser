import { defineKeyframes, defineTokens } from "@pandacss/dev";

export const colors = defineTokens.colors({
  gold: { value: "#ffcf4a" },
  cream: { value: "#fff9ef" },
  plum: { value: "#211941" },
  mint: { value: "#52e2b4" },
  violet: { value: "#6842ed" },
  coral: { value: "#ff756b" },
  ink: { value: "#17123a" }
});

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
