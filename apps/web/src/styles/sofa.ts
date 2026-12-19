import { defineGlobalStyles } from "@pandacss/dev";

export const sofa = defineGlobalStyles({
  "#app.sofa": {
    color: "var(--colors-cream)",
    background: "radial-gradient(ellipse at 28% 30%, #784afa 0, transparent 53%), linear-gradient(130deg, #5c36dc, #351489 88%)",
    height: "100dvh",
    overflow: "auto",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    fontSize: "clamp(18px, 3.2vmin, 50px)"
  },
  ".sofa::before": {
    content: "\"\"",
    position: "fixed",
    inset: "0",
    background: "radial-gradient(circle, #eee8ff29 0.075em, transparent 0.085em) 0 0 / 1.5em 1.5em",
    maskImage: "linear-gradient(100deg, #000, transparent 35% 65%, #000)",
    zIndex: "-1"
  },
  ".sofa.tv .sofa-aurora, .sofa.tv.sofa-lit::after": {
    position: "fixed",
    inset: "0",
    width: "100%",
    height: "100%",
    objectFit: "cover",
    pointerEvents: "none",
    zIndex: "-2"
  },
  "@media (prefers-reduced-motion: no-preference)": {
    ".sofa.tv.sofa-lit:not(.sofa-playing)::after": {
      content: "\"\"",
      background: "radial-gradient(ellipse closest-side, #8665ff72, transparent)",
      animation: "sofa-drift 14s ease-in-out infinite alternate"
    },
    ".sofa-stage.dealt .sofa-category, .sofa-vote-body [aria-pressed=true] .subject-icon": {
      animation: "sofa-turn .32s var(--spring)"
    },
    ".sofa-stage.dealt h1, .sofa-stage.show-picks .sofa-picks, .sofa-board li, .sofa .arriving, .sofa dialog[open]": {
      animation: "sofa-in .24s var(--glide) backwards"
    },
    ".sofa-stage.dealt .sofa-option": {
      animation: "sofa-deal .23s var(--glide) backwards"
    },
    ".sofa-stage.dealt .sofa-option:nth-child(2), .sofa-board li:nth-child(2)": {
      animationDelay: "30ms"
    },
    ".sofa-stage.dealt .sofa-option:nth-child(3), .sofa-board li:nth-child(3)": {
      animationDelay: "60ms"
    },
    ".sofa-stage.dealt .sofa-option:nth-child(4), .sofa-board li:nth-child(n+4)": {
      animationDelay: "90ms"
    },
    ".sofa-stage.just-picked .chosen b, .sofa-stage.show-picks .right:not(.chosen) b, .sofa-board .subject-icon": {
      animation: "sofa-turn .34s var(--spring)"
    },
    ".sofa-stage.show-picks .sofa-fact, .sofa-stage.just-picked .sofa-fact": {
      animation: "sofa-in .28s var(--glide)"
    },
    ".sofa-seconds.urgent": {
      animation: "sofa-pulse 1s ease-in-out 5"
    }
  },
  ".sofa main": {
    display: "grid",
    placeItems: "center",
    width: "100%",
    flex: "1 0 auto",
    padding: "max(4vh, var(--safe-top)) 5vw max(4vh, var(--safe-bottom))"
  },
  ".sofa section": {
    textAlign: "center"
  },
  ".sofa :is(h1, h2, strong, button, b)": {
    fontFamily: "var(--display)",
    fontWeight: "800",
    lineHeight: "1.05"
  },
  ".sofa :is(h1, h2)": {
    letterSpacing: "-.04em",
    textWrap: "balance",
    overflowWrap: "anywhere"
  },
  ".sofa :is(h2, p)": {
    maxWidth: "32ch",
    textWrap: "balance"
  },
  ".sofa p": {
    lineHeight: "1.25"
  },
  ".sofa .sofa-title": {
    color: "var(--colors-cream)",
    fontSize: "2.92em",
    margin: "-.15em 0 .17em",
    overflowWrap: "normal"
  },
  ".sofa-title .wordmark": {
    display: "block",
    width: "min(5.3em, 81vw)",
    height: "auto",
    margin: "0 auto"
  },
  ".sofa-title small": {
    display: "block",
    width: "max-content",
    margin: ".45em auto 0",
    color: "var(--colors-mint)",
    fontSize: ".31em",
    fontWeight: "800",
    letterSpacing: ".16em",
    textShadow: "none",
    textTransform: "uppercase"
  },
  ".sofa-intro, .sofa-party, .sofa-invite, .sofa-board, .sofa-stage, .sofa-form": {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: ".75em"
  },
  ".sofa-intro": {
    width: "min(100%, 22em)"
  },
  ".sofa-welcome h2": {
    fontSize: "1.65em"
  },
  ".sofa-welcome .sofa-hint": {
    color: "#e5dcff",
    fontSize: ".92em"
  },
  ".sofa .sofa-welcome .owl": {
    width: "min(7em, 17vh)"
  },
  ".sofa.phone main": {
    flex: "0 0 auto",
    marginTop: "auto",
    paddingBottom: "1.3em"
  },
  ".sofa.phone main:has(+ .sofa-notice)": {
    marginBottom: "auto"
  },
  ".sofa .owl": {
    position: "relative",
    width: "min(10em, 29vh, 60vw)",
    marginTop: ".5em"
  },
  ".sofa-tag, .sofa-guests span, .sofa-seconds": {
    font: "800 .85em/1.1 var(--display)",
    borderRadius: "2em",
    background: "#2a126aab",
    padding: ".48em .92em",
    whiteSpace: "nowrap"
  },
  ".sofa-tag": {
    color: "var(--colors-plum)",
    background: "var(--colors-gold)"
  },
  ".sofa-seconds": {
    minWidth: "4em",
    fontVariantNumeric: "tabular-nums"
  },
  ".sofa-guests": {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: ".35em"
  },
  ".sofa-guests span": {
    overflow: "hidden",
    maxWidth: "14em",
    textOverflow: "ellipsis"
  },
  ".sofa-guests span:nth-child(3n+1)": {
    background: "var(--colors-mint)",
    color: "var(--colors-plum)"
  },
  ".sofa-guests span:nth-child(3n+2)": {
    background: "var(--colors-gold)",
    color: "var(--colors-plum)"
  },
  ".sofa-form": {
    gap: ".72em",
    width: "min(100%, 18em)"
  },
  ".sofa-form label": {
    fontWeight: "700"
  },
  ".sofa-form input": {
    textAlign: "center",
    background: "var(--colors-cream)",
    fontSize: "1.2em",
    width: "100%",
    padding: ".65em",
    boxShadow: "inset 0 .12em 0 #21194126",
    borderRadius: ".82em",
    border: "none",
    color: "var(--colors-plum)",
    fontWeight: "700"
  },
  ".sofa-form input[maxlength=\"6\"]": {
    textTransform: "uppercase",
    letterSpacing: ".15em"
  },
  ".sofa-form input::placeholder": {
    font: "600 .85em var(--body)",
    color: "#75698e",
    textTransform: "none",
    letterSpacing: "0"
  },
  ".sofa-form button, .sofa footer > .sofa-cta": {
    width: "100%",
    fontSize: "1.1em"
  },
  ".sofa-cta": {
    borderRadius: ".85em",
    background: "var(--colors-gold)",
    color: "var(--colors-plum)",
    boxShadow: "0 .22em #cf8414",
    padding: ".8em 1.5em",
    minHeight: "48px",
    marginBottom: ".22em"
  },
  ".sofa-cta:disabled": {
    opacity: ".6",
    cursor: "default"
  },
  ".sofa :is(.sofa-cta, .sofa-option):enabled:active": {
    transform: "translateY(.2em)",
    boxShadow: "none"
  },
  ".sofa-link": {
    color: "var(--colors-cream)",
    fontSize: ".9em",
    fontWeight: "700",
    textUnderlineOffset: ".25em"
  },
  ".sofa footer": {
    display: "flex",
    flexDirection: "column",
    flex: "none",
    width: "min(90%, 18em)",
    textAlign: "center",
    paddingBottom: "max(3vh, var(--safe-bottom))",
    marginBottom: "auto",
    alignItems: "center",
    gap: ".65em"
  },
  ".sofa footer > .sofa-link": {
    color: "#ede7ff",
    minHeight: "44px",
    fontFamily: "var(--body)",
    fontWeight: "600"
  },
  ".sofa-notice:not(:empty)": {
    position: "fixed",
    top: "var(--safe-top)",
    background: "var(--colors-plum)",
    color: "var(--colors-cream)",
    borderRadius: "1em",
    maxWidth: "90%",
    padding: ".6em 1em",
    textAlign: "center",
    fontSize: "18px"
  },
  ".sofa-lobby": {
    width: "min(100%, 145vh)",
    display: "grid",
    gridTemplateColumns: "1fr 44%",
    gap: "5%",
    alignItems: "center"
  },
  ".sofa-lobby .owl": {
    width: "min(12em, 32vh)"
  },
  ".sofa-party": {
    minWidth: "0"
  },
  ".sofa-party > p": {
    fontSize: "1.25em",
    fontWeight: "700"
  },
  ".sofa-invite": {
    background: "var(--colors-cream)",
    color: "var(--colors-plum)",
    padding: "1.35em 1em",
    borderRadius: "1.5em",
    gap: ".6em",
    boxShadow: "0 .32em #331f79"
  },
  ".sofa-invite h2": {
    fontSize: "1.4em"
  },
  ".sofa-invite a": {
    display: "block",
    width: "min(100%, 42vh)"
  },
  ".sofa-invite img": {
    display: "block",
    width: "100%",
    borderRadius: ".5em",
    imageRendering: "pixelated"
  },
  ".sofa-invite p": {
    maxWidth: "100%",
    fontSize: ".85em",
    overflowWrap: "anywhere"
  },
  ".sofa-invite p b": {
    display: "block",
    letterSpacing: "-.02em"
  },
  ".sofa-invite strong": {
    fontSize: "1.65em",
    color: "#5a32db",
    letterSpacing: ".16em"
  },
  ".sofa-stage": {
    width: "min(100%, 150vh)",
    minWidth: "0",
    gap: "1em"
  },
  ".sofa-stage header": {
    display: "grid",
    gridTemplateColumns: "minmax(max-content, 1fr) auto minmax(max-content, 1fr)",
    width: "100%",
    alignItems: "center",
    gap: ".58em"
  },
  ".sofa-stage .sofa-tag": {
    justifySelf: "start",
    color: "var(--colors-cream)",
    background: "#2a126aab"
  },
  ".sofa-stage .sofa-seconds": {
    justifySelf: "end"
  },
  ".sofa-seconds.urgent": {
    background: "#ff998d",
    color: "var(--colors-plum)"
  },
  ".sofa-seconds.urgent + .sofa-track i": {
    background: "var(--colors-coral)"
  },
  ".sofa-poll .subject-icon, .sofa-tag .subject-icon": {
    margin: "-.17em .3em .07em 0"
  },
  ".sofa-category": {
    gridColumn: "2",
    justifySelf: "center",
    display: "flex",
    alignItems: "center",
    gap: ".35em",
    padding: ".25em .68em",
    borderRadius: ".65em",
    background: "var(--colors-gold)",
    color: "var(--colors-plum)",
    fontSize: "1.2em",
    letterSpacing: "-.025em",
    textWrap: "balance",
    overflowWrap: "anywhere"
  },
  ".sofa-track": {
    gridColumn: "1 / -1",
    height: ".4em",
    width: "100%",
    background: "#26146488",
    borderRadius: ".4em",
    overflow: "hidden"
  },
  ".sofa-track i": {
    display: "block",
    background: "var(--colors-mint)",
    height: "100%",
    transformOrigin: "left",
    transition: "transform .12s linear"
  },
  ".sofa-stage h1": {
    fontSize: "clamp(1.35em, 5.4vmin, 2em)",
    maxWidth: "38ch",
    margin: ".2em 0 .4em"
  },
  ".sofa-options": {
    display: "grid",
    width: "100%",
    gap: ".8em",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))"
  },
  ".sofa .sofa-option": {
    background: "var(--colors-cream)",
    color: "var(--colors-plum)",
    borderRadius: ".8em",
    display: "flex",
    alignItems: "center",
    padding: ".65em .8em",
    gap: ".75em",
    minHeight: "3.5em",
    boxShadow: "0 .22em #2b126a",
    font: "800 1.15em/1.12 var(--display)",
    textAlign: "left",
    overflowWrap: "anywhere"
  },
  ".sofa-option b": {
    background: "var(--colors-gold)",
    borderRadius: ".5em",
    width: "1.9em",
    height: "1.9em",
    display: "grid",
    placeItems: "center",
    flex: "none"
  },
  ".sofa-option:nth-child(2) b": {
    background: "var(--colors-mint)"
  },
  ".sofa-option:nth-child(3) b": {
    background: "var(--colors-coral)"
  },
  ".sofa-option:nth-child(4) b": {
    background: "#b6a2ff"
  },
  ".sofa-option:disabled": {
    cursor: "default"
  },
  ".sofa .sofa-option:is(.pending, .chosen)": {
    background: "var(--colors-gold)"
  },
  ".sofa .sofa-option.right": {
    background: "var(--colors-mint)"
  },
  ".sofa .sofa-option.wrong": {
    background: "var(--colors-coral)"
  },
  ".sofa-option:is(.right, .chosen, .wrong) b": {
    background: "var(--colors-plum)",
    color: "var(--colors-cream)"
  },
  ".sofa-status": {
    fontWeight: "700",
    color: "var(--colors-cream)",
    marginTop: ".25em"
  },
  ".sofa-board": {
    width: "min(100%, 24em)"
  },
  ".sofa-board h1": {
    fontSize: "2.45em"
  },
  ".sofa-board ol": {
    width: "100%",
    margin: "0",
    padding: "0",
    display: "grid",
    gap: ".48em"
  },
  ".sofa-board li": {
    listStyle: "none",
    display: "flex",
    alignItems: "center",
    gap: "1em",
    background: "var(--colors-cream)",
    color: "var(--colors-plum)",
    padding: ".56em 1em",
    borderRadius: ".8em",
    fontWeight: "700"
  },
  ".sofa-board li span": {
    flex: "1",
    textAlign: "left",
    overflowWrap: "anywhere"
  },
  ".sofa-board li:first-child": {
    background: "var(--colors-gold)"
  },
  ".sofa-board li.mine": {
    outline: ".18em solid var(--colors-mint)"
  },
  ".sofa-poll, .sofa-fact": {
    display: "grid",
    gap: ".35em",
    background: "#25115e99",
    color: "var(--colors-cream)",
    borderRadius: "1em",
    padding: ".8em 1.1em",
    fontSize: ".94em",
    overflowWrap: "anywhere"
  },
  ".sofa-voted": {
    display: "grid",
    gap: ".7em",
    width: "min(100%, 18em)",
    padding: ".95em .85em",
    borderRadius: "1.1em",
    background: "#2b126a99",
    border: "1px solid #ffffff22"
  },
  ".sofa-voted div": {
    display: "flex",
    gap: ".35em",
    justifyContent: "center",
    flexWrap: "wrap"
  },
  ".sofa-voted span": {
    display: "inline-flex",
    alignItems: "center",
    gap: ".35em",
    padding: ".4em .72em",
    borderRadius: ".8em",
    fontWeight: "700",
    fontSize: ".86em",
    background: "#ede7ff22"
  },
  ".sofa-voted .subject-icon": {
    color: "var(--colors-gold)"
  },
  ".sofa-poll strong, .sofa-voted strong": {
    color: "var(--colors-mint)"
  },
  ".sofa-poll > span": {
    fontSize: ".9em"
  },
  ".sofa-poll strong": {
    lineHeight: "1.28"
  },
  ".sofa-fact": {
    width: "100%",
    textAlign: "left"
  },
  ".sofa .sofa-fact p": {
    maxWidth: "none",
    textWrap: "pretty"
  },
  ".sofa-fact div": {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: ".5em 1em",
    fontSize: ".9em"
  },
  ".sofa-fact strong": {
    color: "var(--colors-mint)"
  },
  ".sofa-fact a": {
    color: "var(--colors-gold)",
    textDecoration: "underline",
    textUnderlineOffset: ".15em"
  },
  ".sofa-picks": {
    font: "650 .82em/1.2 var(--body)",
    display: "block",
    marginTop: ".25em",
    overflowWrap: "anywhere"
  },
  ".sofa-option > span": {
    minWidth: "0"
  },
  ".sofa dialog": {
    color: "var(--colors-plum)",
    background: "var(--colors-cream)",
    border: "none",
    padding: "0",
    borderRadius: "1.55em",
    fontSize: "clamp(16px, 4vw, 19px)",
    boxShadow: "0 .35em 0 #d9c9b8, 0 1.2em 3em #10072966"
  },
  ".sofa dialog::backdrop": {
    background: "#160940bf"
  },
  ".sofa dialog :focus-visible": {
    outlineColor: "#6139ed"
  },
  ".sofa dialog .sofa-link": {
    color: "#592fde",
    minHeight: "44px"
  },
  ".sofa-leave": {
    width: "min(90vw, 23em)",
    textAlign: "center"
  },
  ".sofa-leave h2": {
    margin: "1.1em .7em .5em"
  },
  ".sofa-leave p": {
    margin: "0 1.2em",
    color: "#615675"
  },
  ".sofa-actions": {
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    gap: "1em",
    flexWrap: "wrap",
    margin: "1.3em 1em"
  },
  ".sofa-actions .sofa-cta": {
    paddingInline: "1em",
    background: "#ff9a94",
    boxShadow: "0 .22em #c65065"
  },
  ".sofa-ballot": {
    width: "min(95vw, 31em)"
  },
  ".sofa-ballot form": {
    display: "flex",
    flexDirection: "column",
    maxHeight: "min(88dvh, 52em)"
  },
  ".sofa-ballot header, .sofa-save": {
    flex: "none",
    padding: ".9em 1.2em",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between"
  },
  ".sofa-ballot header": {
    borderBottom: "1px solid #e8dfd8"
  },
  ".sofa-ballot header button": {
    fontSize: "1.6em",
    minWidth: "44px",
    height: "44px",
    borderRadius: "50%",
    background: "#eee7ff",
    color: "#5226cb"
  },
  ".sofa-vote-body": {
    padding: "1em 1.2em 1.25em",
    overflow: "auto",
    overscrollBehavior: "contain"
  },
  ".sofa-vote-body h3": {
    margin: "0",
    font: "800 1.12em var(--display)",
    letterSpacing: "-.02em"
  },
  ".sofa-vote-body p": {
    fontSize: ".95em",
    color: "#655879"
  },
  ".sofa-counts, .sofa-categories": {
    display: "flex",
    flexWrap: "wrap",
    gap: ".54em",
    marginTop: ".7em"
  },
  ".sofa-counts": {
    marginBottom: "1.35em"
  },
  ".sofa-vote-body :is(button,input)": {
    borderRadius: ".86em",
    padding: ".56em .7em",
    color: "var(--colors-plum)",
    background: "#fff",
    boxShadow: "0 .14em #e8ded6",
    minHeight: "46px",
    fontSize: ".96em",
    flex: "auto",
    border: "1px solid #e8ded6"
  },
  ".sofa-vote-body input": {
    minWidth: "0",
    width: "7em",
    textAlign: "center",
    fontWeight: "700"
  },
  ".sofa-vote-body input::placeholder": {
    color: "#75698e"
  },
  ".sofa-vote-body button[aria-pressed=true], .sofa-counts input:not(:placeholder-shown)": {
    borderColor: "#2ab191",
    background: "var(--colors-mint)",
    boxShadow: "0 .14em #2ab191"
  },
  ".sofa-vote-body .sofa-counts button": {
    minWidth: "42px"
  },
  ".sofa-categories button": {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    textWrap: "balance",
    gap: ".5em"
  },
  ".sofa-categories .subject-icon": {
    color: "#653be0"
  },
  ".sofa-categories [aria-pressed=true] .subject-icon": {
    color: "var(--colors-plum)"
  },
  ".sofa-vote-body button:disabled": {
    opacity: ".55"
  },
  ".sofa :is(.sofa-cta, .sofa-option, .sofa-categories button)": {
    transition: "transform .18s var(--spring), box-shadow .18s, background-color .18s"
  },
  ".sofa-categories button:enabled:active": {
    transform: "scale(.96)"
  },
  ".sofa-save": {
    borderTop: "1px solid #e8dfd8"
  },
  ".sofa-save .sofa-link": {
    textDecoration: "underline",
    minHeight: "44px"
  },
  ".sofa-save .sofa-cta": {
    paddingInline: "1em",
    color: "white",
    background: "#6239ed",
    boxShadow: "0 .22em #43229e"
  },
  ".sofa.tv .sofa-lobby .owl": {
    width: "min(8em, 21vh)"
  },
  ".sofa.tv .sofa-stage[data-phase=\"reveal\"]": {
    gap: ".58em"
  },
  ".sofa.tv .sofa-stage[data-phase=\"reveal\"] h1": {
    fontSize: "1.5em",
    margin: "0"
  },
  ".sofa.tv .sofa-fact": {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "1em"
  },
  ".sofa.tv .sofa-fact strong": {
    whiteSpace: "nowrap"
  },
  ".sofa.tv .sofa-stage[data-phase=\"reveal\"] .sofa-option": {
    fontSize: "1.14em",
    minHeight: "3.2em"
  },
  ".sofa.tv .sofa-picks": {
    fontSize: ".78em"
  },
  ".sofa.tv .sofa-stage[data-phase=\"reveal\"] .sofa-guests": {
    fontSize: ".9em"
  },
  "@media (min-aspect-ratio: 11/10) and (min-width: 661px)": {
    "#app.sofa.tv": {
      fontSize: "4.12vmin"
    },
    ".sofa.tv main": {
      gridTemplateColumns: "minmax(0, 1fr)",
      padding: "4vh 5vw"
    },
    ".sofa.tv .sofa-stage": {
      width: "100%",
      gap: ".72em"
    },
    ".sofa.tv .sofa-stage[data-phase=\"question\"] h1": {
      fontSize: "1.78em",
      maxWidth: "100%",
      margin: ".08em 0"
    },
    ".sofa.tv .sofa-stage[data-phase=\"reveal\"]": {
      gap: ".55em"
    },
    ".sofa.tv .sofa-options": {
      gap: ".63em"
    },
    ".sofa.tv .sofa-option": {
      fontSize: "1.2em",
      padding: ".5em .68em",
      minHeight: "3.05em",
      gap: ".6em"
    },
    ".sofa.tv .sofa-option b": {
      width: "1.72em",
      height: "1.72em"
    },
    ".sofa.tv .sofa-lobby": {
      width: "100%"
    },
    ".sofa.tv .sofa-party": {
      gap: ".5em"
    },
    ".sofa.tv .sofa-invite": {
      padding: ".9em",
      gap: ".45em"
    },
    ".sofa.tv .sofa-invite p b": {
      fontSize: "min(1em, 1.72vw)"
    },
    ".sofa.tv .sofa-board": {
      width: "min(100%, 30em)"
    },
    ".sofa.tv .sofa-board h1": {
      fontSize: "2em"
    }
  },
  "@media (max-aspect-ratio: 11/10), (max-width: 660px)": {
    "#app.sofa": {
      fontSize: "clamp(17px, 4.8vw, 25px)"
    },
    ".sofa-lobby": {
      display: "flex",
      flexDirection: "column",
      gap: "1em"
    },
    ".sofa-lobby .owl": {
      display: "none"
    },
    ".sofa-lobby .sofa-title": {
      margin: "0",
      fontSize: "2.5em"
    },
    ".sofa-invite": {
      padding: "1em",
      width: "min(100%, 20em)"
    },
    ".sofa-invite a": {
      width: "min(100%, 30vh)"
    },
    ".sofa-stage": {
      gap: ".8em"
    },
    ".sofa-stage header": {
      gridTemplateColumns: "1fr auto",
      fontSize: ".88em",
      gap: ".68em"
    },
    ".sofa-stage .sofa-seconds": {
      gridArea: "1 / 2"
    },
    ".sofa-stage[data-phase=\"reveal\"] .sofa-tag": {
      gridColumn: "1 / -1",
      justifySelf: "center"
    },
    ".sofa-category": {
      gridColumn: "1 / -1",
      order: "1"
    },
    ".sofa-stage h1": {
      fontSize: "1.45em"
    },
    ".sofa-options": {
      gridTemplateColumns: "minmax(0, 1fr)",
      gap: ".68em"
    },
    ".sofa .sofa-option": {
      minHeight: "3.2em",
      fontSize: "1em",
      padding: ".63em"
    },
    ".sofa.phone .sofa-intro:has(.sofa-cta) .owl": {
      width: "min(8em, 18vh)"
    },
    ".sofa .sofa-title": {
      fontSize: "min(2.92em, 13.2vw)"
    }
  }
});
