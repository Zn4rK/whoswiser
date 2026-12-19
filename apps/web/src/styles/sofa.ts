import { defineGlobalStyles } from "@pandacss/dev";

export const sofa = defineGlobalStyles({
  "#app.sofa": {
    "--lemon": "var(--colors-gold)",
    "--cream": "var(--colors-cream)",
    "--plum": "var(--colors-plum)",
    "--mint": "var(--colors-mint)",
    "--violet": "var(--colors-violet)",
    "--coral": "var(--colors-coral)",
    "--edge": "#331f79",
    "--light": "#dbd3ff",
    color: "var(--cream)",
    background: "radial-gradient(ellipse at 28% 30%, #784afa 0, transparent 53%),     linear-gradient(130deg, #5c36dc, #351489 88%)",
    maxWidth: "none",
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
    ".sofa-stage.dealt h1, .sofa-stage.show-picks .sofa-picks, .sofa-board li, .sofa .arriving, .sofa-ballot[open]": {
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
    color: "var(--cream)",
    fontSize: "2.92em",
    transform: "rotate(-3deg)",
    textShadow: "0 .06em #29126e",
    margin: "-.28em 0 .17em",
    overflowWrap: "normal"
  },
  ".sofa-title small": {
    display: "block",
    width: "max-content",
    margin: ".22em auto 0",
    color: "var(--mint)",
    fontSize: ".37em",
    fontWeight: "800",
    letterSpacing: ".04em",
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
    color: "var(--plum)",
    background: "var(--lemon)"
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
    background: "var(--mint)",
    color: "var(--plum)"
  },
  ".sofa-guests span:nth-child(3n+2)": {
    background: "var(--lemon)",
    color: "var(--plum)"
  },
  ".sofa-form": {
    gap: ".55em",
    width: "min(100%, 16em)"
  },
  ".sofa-form label": {
    fontWeight: "700"
  },
  ".sofa-form input": {
    textAlign: "center",
    background: "var(--cream)",
    fontSize: "1.2em",
    width: "100%",
    padding: ".55em",
    borderRadius: ".75em",
    border: "none",
    color: "var(--plum)",
    fontWeight: "700"
  },
  ".sofa-form input[maxlength=\"6\"]": {
    textTransform: "uppercase",
    letterSpacing: ".15em"
  },
  ".sofa-form button": {
    width: "100%"
  },
  ".sofa-cta": {
    borderRadius: ".85em",
    background: "var(--lemon)",
    color: "var(--plum)",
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
    color: "var(--cream)",
    fontSize: ".9em",
    fontWeight: "700",
    textUnderlineOffset: ".25em"
  },
  ".sofa footer:not(:empty)": {
    display: "flex",
    padding: "0 4vw max(4vh, var(--safe-bottom))",
    alignItems: "center",
    justifyContent: "center",
    gap: "1em",
    flexWrap: "wrap"
  },
  ".sofa-notice:not(:empty)": {
    position: "fixed",
    top: "var(--safe-top)",
    background: "var(--plum)",
    color: "var(--cream)",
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
    background: "var(--cream)",
    color: "var(--plum)",
    padding: "1.35em 1em",
    borderRadius: "1.5em",
    gap: ".6em",
    boxShadow: "0 .32em var(--edge)"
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
    color: "var(--cream)",
    background: "#2a126aab"
  },
  ".sofa-stage .sofa-seconds": {
    justifySelf: "end"
  },
  ".sofa-seconds.urgent": {
    background: "#ff998d",
    color: "var(--plum)"
  },
  ".sofa-seconds.urgent + .sofa-track i": {
    background: "var(--coral)"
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
    background: "var(--lemon)",
    color: "var(--plum)",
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
    background: "var(--mint)",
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
    background: "var(--cream)",
    color: "var(--plum)",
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
    background: "var(--lemon)",
    borderRadius: ".5em",
    width: "1.9em",
    height: "1.9em",
    display: "grid",
    placeItems: "center",
    flex: "none"
  },
  ".sofa-option:nth-child(2) b": {
    background: "var(--mint)"
  },
  ".sofa-option:nth-child(3) b": {
    background: "var(--coral)"
  },
  ".sofa-option:nth-child(4) b": {
    background: "#b6a2ff"
  },
  ".sofa-option:disabled": {
    cursor: "default"
  },
  ".sofa .sofa-option:is(.pending, .chosen)": {
    background: "var(--lemon)"
  },
  ".sofa .sofa-option.right": {
    background: "var(--mint)"
  },
  ".sofa .sofa-option.wrong": {
    background: "var(--coral)"
  },
  ".sofa-option:is(.right, .chosen, .wrong) b": {
    background: "var(--plum)",
    color: "var(--cream)"
  },
  ".sofa-status": {
    fontWeight: "700",
    color: "var(--cream)",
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
    background: "var(--cream)",
    color: "var(--plum)",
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
    background: "var(--lemon)"
  },
  ".sofa-board li.mine": {
    outline: ".18em solid var(--mint)"
  },
  ".sofa-poll, .sofa-fact": {
    display: "grid",
    gap: ".35em",
    background: "#25115e99",
    color: "var(--cream)",
    borderRadius: "1em",
    padding: ".8em 1.1em",
    fontSize: ".94em",
    overflowWrap: "anywhere"
  },
  ".sofa-poll strong, .sofa-voted": {
    color: "var(--mint)"
  },
  ".sofa-poll > span": {
    fontSize: ".9em"
  },
  ".sofa-poll strong": {
    lineHeight: "1.28"
  },
  ".sofa-intro .sofa-poll": {
    width: "min(100%, 20em)",
    fontSize: ".88em"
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
    color: "var(--mint)"
  },
  ".sofa-fact a": {
    color: "var(--lemon)",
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
  ".sofa-join": {
    display: "flex",
    gap: ".4em",
    alignItems: "center",
    fontWeight: "700",
    cursor: "pointer"
  },
  ".sofa-join input": {
    width: "1.3em",
    height: "1.3em",
    accentColor: "var(--mint)"
  },
  ".sofa-ballot": {
    width: "min(94vw, 29em)",
    color: "var(--cream)",
    background: "#392185",
    border: "0",
    padding: "0",
    borderRadius: "1.4em",
    fontSize: "clamp(16px, 4vw, 19px)",
    boxShadow: "0 .35em 0 #200e53"
  },
  ".sofa-name, .sofa-manage": {
    border: "none",
    borderRadius: "1.4em",
    padding: "1.3em",
    textAlign: "center",
    background: "#392185",
    color: "var(--cream)",
    fontSize: "clamp(16px, 4vw, 21px)"
  },
  ".sofa-name p, .sofa-manage p": {
    margin: ".75em auto"
  },
  ".sofa-name .sofa-link, .sofa-manage .sofa-link, .sofa footer button.sofa-link": {
    minHeight: "44px"
  },
  ".sofa-manage": {
    width: "min(94vw, 23em)",
    overflowWrap: "anywhere",
    maxHeight: "85vh"
  },
  ".sofa-manage header, .sofa-manage li, .sofa-actions": {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: ".75em"
  },
  ".sofa-manage ul": {
    padding: "0",
    margin: ".5em 0 0"
  },
  ".sofa-manage li": {
    textAlign: "left",
    padding: ".3em 0",
    borderTop: "1px solid #ffffff30"
  },
  ".sofa-manage li .sofa-link": {
    color: "#ffcdcb",
    flex: "none"
  },
  ".sofa-actions": {
    justifyContent: "center",
    flexWrap: "wrap",
    marginTop: "1.2em"
  },
  ".sofa-actions .sofa-cta": {
    paddingInline: "1em",
    background: "#ff9a94",
    boxShadow: "0 .22em #c65065"
  },
  ".sofa dialog::backdrop": {
    background: "#100729be"
  },
  ".sofa-ballot form": {
    display: "flex",
    flexDirection: "column",
    maxHeight: "88dvh"
  },
  ".sofa-ballot header, .sofa-save": {
    padding: ".7em 1.1em",
    background: "#2a156c",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between"
  },
  ".sofa-ballot header button": {
    fontSize: "1.6em",
    minWidth: "44px",
    height: "44px"
  },
  ".sofa-vote-body": {
    padding: ".9em 1.1em 1.1em",
    overflow: "auto",
    overscrollBehavior: "contain"
  },
  ".sofa-vote-body h3": {
    margin: "0",
    font: "800 1.12em var(--display)"
  },
  ".sofa-vote-body p": {
    fontSize: ".95em",
    color: "var(--light)"
  },
  ".sofa-counts, .sofa-categories": {
    display: "flex",
    flexWrap: "wrap",
    gap: ".42em",
    marginTop: ".7em"
  },
  ".sofa-counts": {
    marginBottom: "1em"
  },
  ".sofa-vote-body :is(button,input)": {
    borderRadius: ".72em",
    padding: ".5em .68em",
    background: "#593cb9",
    minHeight: "44px",
    fontSize: ".94em",
    flex: "auto",
    border: "1px solid #ffffff27"
  },
  ".sofa-counts input": {
    width: "7em",
    textAlign: "center",
    color: "var(--plum)",
    background: "var(--cream)"
  },
  ".sofa-vote-body button[aria-pressed=true]": {
    background: "var(--mint)",
    color: "var(--plum)"
  },
  ".sofa-categories button": {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    textWrap: "balance",
    gap: ".48em",
    transition: "background .16s, color .16s"
  },
  ".sofa-categories .subject-icon": {
    color: "#ffdf79"
  },
  ".sofa-categories [aria-pressed=true] .subject-icon": {
    color: "var(--plum)"
  },
  ".sofa-vote-body button:disabled": {
    opacity: ".48"
  },
  ".sofa :is(.sofa-cta, .sofa-option, .sofa-categories button)": {
    transition: "transform .18s var(--spring), box-shadow .18s, background-color .18s"
  },
  ".sofa-categories button:enabled:active": {
    transform: "scale(.96)"
  },
  ".sofa-save .sofa-link": {
    textDecoration: "underline",
    minHeight: "44px"
  },
  ".sofa-save .sofa-cta": {
    paddingInline: "1em"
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
    },
    ".sofa.host .sofa-lobby": {
      gap: ".6em"
    },
    ".sofa.host .sofa-party": {
      gap: ".45em"
    },
    ".sofa.host .sofa-invite a": {
      width: "min(100%, 22vh)"
    },
    ".sofa.host .sofa-invite": {
      padding: ".75em",
      gap: ".3em"
    },
    ".sofa.host footer": {
      gap: ".8em"
    },
    ".sofa.host .sofa-cta": {
      padding: ".65em 1em"
    }
  },
  "@media (prefers-reduced-motion: reduce)": {
    "#app.sofa, #app.sofa *": {
      transition: "none !important",
      animation: "none !important"
    }
  }
});
