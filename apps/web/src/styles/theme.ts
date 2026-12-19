import { defineKeyframes, defineTokens } from "@pandacss/dev";

export const colors = defineTokens.colors({
  gold: {
    value: "#ffcf4a"
  },
  cream: {
    value: "#fff9ef"
  },
  plum: {
    value: "#211941"
  },
  mint: {
    value: "#52e2b4"
  },
  violet: {
    value: "#6842ed"
  },
  coral: {
    value: "#ff756b"
  },
  ink: {
    value: "#17123a"
  },
  dusk: {
    value: "#231b55"
  },
  haze: {
    value: "#342a78"
  },
  mist: {
    value: "#b9b2e8"
  },
  paper: {
    value: "#fbf9ff"
  },
  sun: {
    value: "#ffc531"
  },
  right: {
    value: "#12b886"
  },
  wrong: {
    value: "#f2456b"
  }
});

export const keyframes = defineKeyframes({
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
  "screen-out": {
    to: {
      opacity: "0",
      transform: "translateX(-9%) scale(0.97)"
    }
  },
  "screen-in": {
    from: {
      opacity: "0",
      transform: "translateX(14%)"
    }
  },
  "screen-out-back": {
    to: {
      opacity: "0",
      transform: "translateX(14%)"
    }
  },
  "screen-in-back": {
    from: {
      opacity: "0",
      transform: "translateX(-9%) scale(0.97)"
    }
  },
  "fly-in": {
    from: {
      transform: "translateY(28px) rotate(14deg) scale(.6)",
      opacity: "0"
    }
  },
  dot: {
    "0%, 60%, 100%": {
      transform: "none",
      opacity: "0.4"
    },
    "30%": {
      transform: "translateY(-5px)",
      opacity: "1"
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
