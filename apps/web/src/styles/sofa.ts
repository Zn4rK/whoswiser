import { defineGlobalStyles } from "@pandacss/dev";
import { golden, primaryAction, space, tvSpacing } from "./theme";

const tile = {
  color: "var(--colors-ink)",
  background: "linear-gradient(#fff, #f8f6ff)",
  border: "2px solid #fff",
  boxShadow: "0 .18em #c3b4e8, 0 .45em .82em #6540a030"
};

export const sofa = defineGlobalStyles({
  "#app.sofa": {
    color: "var(--colors-ink)",
    background: "#c5e7ff",
    height: "100dvh",
    overflow: "auto",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    fontSize: "clamp(18px, 3.2vmin, 50px)"
  },
  ".sofa::before": {
    content: '""',
    position: "fixed",
    inset: "0",
    background: "var(--sky) center / cover no-repeat",
    zIndex: "-3"
  },
  ".sofa-sparks": {
    position: "fixed",
    inset: "0",
    overflow: "hidden",
    pointerEvents: "none",
    zIndex: "-1",
    opacity: "0",
    transition: "opacity .45s ease"
  },
  ".sofa-sparks svg": { position: "absolute", height: "auto" },
  ".sofa.tv .sofa-aurora, .sofa.tv.sofa-lit::after": {
    position: "fixed",
    inset: "0",
    width: "100%",
    height: "100%",
    opacity: ".14",
    objectFit: "cover",
    pointerEvents: "none",
    zIndex: "-2"
  },
  "@media (prefers-reduced-motion: no-preference)": {
    // Keep motion outside the layout tree measured by fitTV. The drift works
    // even on receivers that cannot play the silent lighting loop.
    ".sofa.tv::before": {
      animation: "sofa-sky 12s ease-in-out -5s infinite alternate paused"
    },
    ".sofa-sparks svg": {
      animation: "sofa-spark 6s linear infinite paused"
    },
    ".sofa.tv.sofa-lit::before, .sofa-lit .sofa-sparks svg": { animationPlayState: "running" },
    ".sofa-lit .sofa-sparks": { opacity: "1" },
    ".sofa.tv.sofa-lit:not(.sofa-playing)::after": {
      content: "\"\"",
      background: "radial-gradient(ellipse closest-side, #7941e3, transparent)",
      animation: "sofa-drift 14s ease-in-out infinite alternate"
    },
    ".sofa-vote-body [aria-pressed=true] .subject-icon": {
      animation: "sofa-turn .32s var(--spring)"
    },
    ".sofa-stage.show-picks .sofa-picks, .sofa-board li, .sofa .arriving, .sofa dialog[open]": {
      animation: "sofa-in .24s var(--glide) backwards"
    },
    ".sofa-board li:nth-child(2)": {
      animationDelay: "30ms"
    },
    ".sofa-board li:nth-child(3)": {
      animationDelay: "60ms"
    },
    ".sofa-board li:nth-child(n+4)": {
      animationDelay: "90ms"
    },
    ".sofa-stage.just-picked .chosen b, .sofa-stage.show-picks .right:not(.chosen) b, .sofa-finale img": {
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
    gridTemplateColumns: "minmax(0, 1fr)",
    width: "100%",
    flex: "1 0 auto",
    padding: `var(--safe-top) ${space.gutter} var(--safe-bottom)`
  },
  ".sofa section": {
    minWidth: "0",
    textAlign: "center"
  },
  ".sofa :is(h1, h2, strong, button, b)": {
    fontFamily: "var(--display)",
    fontWeight: "800",
    lineHeight: "1.05"
  },
  ".sofa :is(h1, h2)": {
    letterSpacing: "-.035em",
    textWrap: "balance",
    overflowWrap: "anywhere"
  },
  ".sofa p": {
    lineHeight: "1.25",
    textWrap: "balance"
  },
  ".sofa :focus-visible": { outlineColor: "#4b27c1" },
  ".sofa button": { touchAction: "manipulation" },
  ".sofa .owl": {
    width: "min(10em, 28vh, 60vw)",
    filter: "drop-shadow(0 .24em .04em #704bac28)"
  },
  ".sofa .owl i": {
    backgroundColor: "#ffbf19",
    filter: "drop-shadow(0 .08em #db8217)"
  },
  ".sofa .sofa-title": {
    width: "100%",
    position: "relative",
    fontSize: "2.92em",
    margin: "-.22em 0 .11em",
    overflowWrap: "normal"
  },
  ".sofa-title .wordmark": {
    display: "block",
    width: "min(5.85em, 100%)",
    height: "auto",
    margin: "0 auto",
    filter: "drop-shadow(0 .055em #fff) drop-shadow(0 .05em .09em #7342b43b)"
  },
  ".sofa-title small, .sofa-finale": {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: space.tight,
    marginTop: ".65em",
    color: "#5530bf",
    fontSize: ".3em",
    fontWeight: "800",
    letterSpacing: ".14em",
    textShadow: "0 .08em #ffffffa6",
    textTransform: "uppercase"
  },
  ".sofa-title small::before, .sofa-title small::after": {
    content: '""',
    height: ".18em",
    width: "1.6em",
    background: "#7352d2",
    borderRadius: "1em",
    boxShadow: "0 .07em #ffffffad"
  },
  ".sofa-intro, .sofa-party, .sofa-invite, .sofa-board, .sofa-stage, .sofa-form, .sofa-card, .sofa-roster": {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: space.item
  },
  ".sofa-intro": { width: "min(100%, 21em)", gap: space.section },
  ".sofa-card, .sofa-roster, .sofa-invite": {
    ...tile,
    width: "100%",
    borderRadius: "1.42em",
    padding: space.card,
    boxShadow: "0 .26em #c6b7ed, 0 .43em .1em #7749b41c, 0 .9em 1.7em #53408e2e"
  },
  ".sofa-welcome h2": { fontSize: "1.65em" },
  ".sofa-hint": { color: "var(--colors-muted)", fontSize: ".92em" },
  ".sofa .sofa-welcome .owl": { width: "min(8.5em, 20vh)" },
  ".sofa.phone main": {
    flex: "0 0 auto",
    marginTop: "auto",
    paddingBottom: space.section
  },
  ".sofa.phone main:has(+ .sofa-notice)": { marginBottom: "auto" },
  // Keep the topic anchored when a private explanation or other players' names arrive.
  ".sofa.phone main:has(.sofa-stage)": { marginTop: "0", flex: "1 0 auto", alignItems: "start" },
  ".sofa-tag, .sofa-seconds": {
    font: "800 .9em/1.1 var(--display)",
    borderRadius: "2em",
    color: "white",
    background: "linear-gradient(#7856f6, #5c38d5)",
    padding: ".48em .92em",
    boxShadow: "inset 0 .09em #b8aaff, 0 .14em #4821bc, 0 .3em .55em #5633932e",
    whiteSpace: "nowrap"
  },
  ".sofa-tag": { fontVariantNumeric: "tabular-nums" },
  ".sofa-guests": {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: space.tight
  },
  ".sofa-guests:empty": { display: "none" },
  ".sofa-guests span": {
    font: "800 .9em/1.15 var(--display)",
    borderRadius: "2em",
    padding: ".4em .78em",
    whiteSpace: "nowrap",
    boxShadow: "inset 0 -.13em #5326701c, 0 .1em .3em #533e8321",
    overflow: "hidden",
    maxWidth: "14em",
    textOverflow: "ellipsis",
    background: "#d8c6ff"
  },
  ".sofa-guests span:nth-child(3n+1)": { background: "#7df1ce" },
  ".sofa-guests span:nth-child(3n+2)": { background: "#ffda65" },
  ".sofa-form": { width: "100%" },
  ".sofa-form label": { font: "800 1.25em/1.1 var(--display)" },
  ".sofa-form input": {
    textAlign: "center",
    background: "#f1edff",
    fontSize: "1.2em",
    width: "100%",
    padding: space.item,
    boxShadow: "inset 0 .1em #2519480a",
    borderRadius: ".86em",
    border: "2px solid #d6cbfb",
    fontWeight: "700"
  },
  ".sofa-form input[maxlength='6']": {
    textTransform: "uppercase",
    letterSpacing: ".15em"
  },
  ".sofa-form input::placeholder": {
    font: "600 .85em var(--body)",
    color: "#635986",
    textTransform: "none",
    letterSpacing: "0"
  },
  ".sofa-form button, .sofa footer > .sofa-cta": {
    width: "100%",
    fontSize: "1.1em"
  },
  ".sofa .sofa-cta": {
    ...primaryAction,
    padding: `${space.inset} ${space.card}`
  },
  ".sofa-cta:disabled": { filter: "saturate(.38)", cursor: "default" },
  ".sofa :is(.sofa-cta, .sofa-option):enabled:active": {
    transform: "translateY(.17em)",
    boxShadow: "none"
  },
  ".sofa-link": {
    color: "#4923ba",
    fontSize: ".9em",
    fontWeight: "700",
    textUnderlineOffset: ".25em"
  },
  ".sofa footer": {
    display: "flex",
    flexDirection: "column",
    flex: "none",
    width: `min(100% - 2 * ${space.gutter}, 21em)`,
    textAlign: "center",
    paddingBottom: "var(--safe-bottom)",
    marginBottom: "auto",
    alignItems: "center",
    gap: space.item
  },
  ".sofa footer > .sofa-link, .sofa footer > p": {
    color: "var(--colors-ink)",
    background: "#ffffffc9",
    borderRadius: "2em",
    padding: `${space.tight} ${space.card}`,
    minHeight: "44px",
    fontFamily: "var(--body)",
    fontWeight: "700"
  },
  ".sofa-notice:not(:empty)": {
    position: "fixed",
    top: "var(--safe-top)",
    background: "var(--colors-ink)",
    color: "white",
    borderRadius: "1em",
    maxWidth: `calc(100% - 2 * ${space.gutter})`,
    padding: `${space.item} ${space.inset}`,
    textAlign: "center",
    fontSize: "18px",
    zIndex: "2"
  },

  // Keep the roster separate from the invitation. Keep the QR image still and its white margin intact.
  ".sofa-lobby": {
    width: "min(100%, 150vh)",
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) 42%",
    gap: "6%",
    alignItems: "center"
  },
  ".sofa-lobby .owl": { width: "min(8em, 31vh)" },
  ".sofa-lobby .sofa-title": { marginTop: "0" },
  ".sofa-party": { minWidth: "0" },
  ".sofa-roster": { padding: `${space.item} ${space.card} ${space.inset}`, gap: space.tight },
  ".sofa-roster > p": {
    display: "flex",
    gap: ".3em",
    alignItems: "center",
    font: "800 1.15em/1.12 var(--display)",
    letterSpacing: "-.03em"
  },
  ".sofa-roster > p > img": {
    width: "2.15em",
    height: "1.8em",
    objectFit: "contain"
  },
  ".sofa-invite": {
    gap: space.inset,
    background: "linear-gradient(165deg, #8659fc, #5635d5 70%, #4e32c2)",
    color: "#fff",
    border: ".13em solid white",
    boxShadow: "inset 0 .1em #b794ff, 0 .22em #a690df, 0 .64em 1.3em #54329f52"
  },
  ".sofa-invite h2": {
    fontSize: "1.23em",
    lineHeight: "1.12",
    maxWidth: "16ch",
    textShadow: "0 .07em #3d259d"
  },
  ".sofa-invite a": {
    display: "block",
    width: "min(100%, 44vh, 10.75em)",
    aspectRatio: "1",
    borderRadius: ".8em",
    background: "white",
    boxShadow: "0 .14em #351b99, 0 .26em .4em #1c12542b"
  },
  ".sofa-invite img": {
    display: "block",
    width: "100%",
    aspectRatio: "1",
    borderRadius: "inherit",
    imageRendering: "pixelated"
  },
  ".sofa-manual": { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: space.tight, maxWidth: "100%" },
  ".sofa-invite p": { fontSize: ".83em", overflowWrap: "anywhere" },
  ".sofa-invite p b": { display: "block", letterSpacing: "-.02em", lineHeight: "1.25" },
  ".sofa-invite strong": {
    fontSize: "1.6em",
    color: "#ffe375",
    textShadow: "0 .075em #381888",
    letterSpacing: ".15em",
    paddingLeft: ".15em"
  },

  // The prompt and answers occupy their final space from the first frame.
  ".sofa-stage": { width: "min(100%, 150vh)", gap: space.inset },
  ".sofa-stage[data-started=false] :is(h1, .sofa-option, .sofa-timer > *, .sofa-status, .sofa-guests)": { opacity: "0" },
  ".sofa-stage header": {
    display: "grid",
    gridTemplateColumns: "minmax(max-content, 1fr) auto minmax(max-content, 1fr)",
    width: "100%",
    alignItems: "center",
    gap: space.item
  },
  ".sofa-timer, .sofa-summary": { display: "contents" },
  ".sofa-stage .sofa-tag": { justifySelf: "start" },
  ".sofa-stage header .wordmark": { width: "6em", justifySelf: "end" },
  ".sofa-stage .sofa-seconds": {
    ...tile,
    justifySelf: "end",
    color: "#5429bd",
    fontVariantNumeric: "tabular-nums",
    minWidth: "4em",
    fontSize: "1em",
    padding: ".35em .72em"
  },
  ".sofa-stage .sofa-seconds.urgent": { color: "#8d1d23", background: "#ffd1c2" },
  ".sofa-seconds.urgent + .sofa-track i": { background: "linear-gradient(#ff9756,#ff5c5a)" },
  ".sofa-heading": {
    gridColumn: "2",
    justifySelf: "center",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: space.detail,
    minWidth: "0",
    maxWidth: "100%",
    textShadow: "0 .06em #ffffffc9, 0 0 .45em #ffffffce",
    overflowWrap: "anywhere",
    textWrap: "balance"
  },
  ".sofa-label": {
    display: "flex",
    alignItems: "center",
    color: "#48346e",
    gap: space.tight,
    maxWidth: "100%",
    fontSize: ".85em"
  },
  ".sofa-topic": {
    font: "950 1.26em/1.1 var(--display)",
    letterSpacing: "-.025em",
    maxWidth: "100%"
  },
  ".sofa-topic span": {
    display: "inline-block",
    maxWidth: "100%"
  },
  ".sofa-underline": {
    width: "2.9em",
    height: ".225em",
    marginTop: ".1em"
  },
  ".sofa-underline i": {
    display: "block",
    height: "100%",
    borderRadius: "1em",
    background: "#ffcb28",
    boxShadow: "0 .06em #f7a922"
  },
  ".sofa-track": {
    gridColumn: "1 / -1",
    height: ".48em",
    width: "100%",
    background: "#ebebff",
    boxShadow: "0 0 0 .11em #fff, inset 0 .09em #5e30ad30",
    borderRadius: ".4em",
    overflow: "hidden"
  },
  ".sofa-track i": {
    display: "block",
    background: "linear-gradient(#9773ff, #6841df)",
    height: "100%",
    transformOrigin: "left",
    borderRadius: "inherit",
    transition: "transform .12s linear"
  },
  ".sofa-stage h1": {
    width: "100%",
    color: "var(--colors-ink)",
    background: "linear-gradient(170deg, #fff, #f8f6fffa)",
    borderRadius: ".85em",
    border: ".06em solid #ffffff",
    padding: ".5em .7em",
    boxShadow: "0 .13em #c4b8ee, 0 .25em .6em #45329122",
    fontSize: "clamp(1.35em, 5.4vmin, 2em)",
    lineHeight: "1.09"
  },
  ".sofa-options": {
    display: "grid",
    width: "100%",
    gap: space.item,
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))"
  },
  ".sofa .sofa-option": {
    ...tile,
    "--choice": "var(--colors-gold)",
    "--edge": "#dc8b22",
    borderRadius: ".94em",
    display: "flex",
    alignItems: "center",
    padding: `${space.item} ${space.inset}`,
    gap: space.item,
    minHeight: "3.5em",
    font: "800 1.15em/1.12 var(--display)",
    textAlign: "left",
    overflowWrap: "anywhere"
  },
  ".sofa .sofa-option:nth-child(2)": { "--choice": "var(--colors-mint)", "--edge": "#28b997" },
  ".sofa .sofa-option:nth-child(3)": { "--choice": "var(--colors-coral)", "--edge": "#dc6151" },
  ".sofa .sofa-option:nth-child(4)": { "--choice": "var(--colors-lilac)", "--edge": "#9267e7" },
  ".sofa-option b": {
    background: "linear-gradient(#ffffff54, transparent 70%), var(--choice)",
    boxShadow: "inset 0 .09em #ffffff69, 0 .115em var(--edge), 0 .16em .18em #44257221",
    borderRadius: "50%",
    width: "1.92em",
    height: "1.92em",
    display: "grid",
    placeItems: "center",
    flex: "none"
  },
  ".sofa-option b svg": { width: "1.28em", height: "1.28em" },
  ".sofa-sr-only": {
    position: "absolute",
    width: "1px",
    height: "1px",
    overflow: "hidden",
    clipPath: "inset(50%)",
    whiteSpace: "nowrap"
  },
  ".sofa-option:disabled": { cursor: "default", opacity: "1" },
  ".sofa .sofa-option:is(.pending, .chosen)": { ...golden },
  ".sofa .sofa-option.right": {
    background: "linear-gradient(#93f6cd, var(--colors-mint))",
    boxShadow: "0 .18em #29b296, 0 .36em .74em #23726429"
  },
  ".sofa .sofa-option.wrong": {
    background: "linear-gradient(#ffc4ad, var(--colors-coral))",
    boxShadow: "0 .18em #df625b, 0 .36em .74em #be403129"
  },
  ".sofa-option:is(.right, .chosen, .wrong) b": {
    background: "var(--colors-ink)",
    color: "white",
    boxShadow: "0 .1em #ffffff55"
  },
  ".sofa-status": {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: space.item,
    borderRadius: "2em",
    padding: ".32em .86em",
    background: "#ffffffeb",
    fontWeight: "700",
    marginTop: ".12em"
  },
  ".sofa-lamps": { display: "flex", gap: ".23em" },
  ".sofa-lamps i": {
    width: ".45em",
    height: ".45em",
    borderRadius: "50%",
    background: "#d7cbfc",
    boxShadow: "inset 0 .06em #35167230",
    transition: "background-color .2s, transform .2s var(--spring)"
  },
  ".sofa-lamps i[data-lit=true]": { background: "var(--colors-violet)", transform: "scale(1.14)" },
  ".sofa-board": {
    ...tile,
    width: "min(100%, 24em)",
    padding: space.card,
    borderRadius: "1.4em",
    marginTop: space.section
  },
  ".sofa-finale": {
    marginTop: "-2.4em",
    flexDirection: "column",
    fontSize: ".8em",
    fontFamily: "var(--display)"
  },
  ".sofa-finale img": {
    height: "4.6em",
    width: "4.6em",
    objectFit: "contain",
    filter: "drop-shadow(0 .15em .24em #aa6d382b)"
  },
  ".sofa-board h1": { fontSize: "2.1em" },
  ".sofa-board ol": {
    width: "100%",
    margin: "0",
    padding: "0",
    display: "grid",
    gap: space.tight
  },
  ".sofa-board li": {
    listStyle: "none",
    display: "flex",
    alignItems: "center",
    gap: space.item,
    background: "#ede7ff",
    padding: ".43em .8em",
    borderRadius: ".85em",
    fontWeight: "700",
    boxShadow: "0 .12em #d9cdfa"
  },
  ".sofa-board li b": {
    width: "1.45em",
    height: "1.45em",
    display: "grid",
    placeItems: "center",
    borderRadius: "50%",
    color: "white",
    background: "var(--colors-violet)"
  },
  ".sofa-board li span": { flex: "1", textAlign: "left", overflowWrap: "anywhere" },
  ".sofa-board li[data-winner=true]": { ...golden },
  ".sofa-board li.mine": { outline: ".15em solid #6949ec" },
  ".sofa-poll, .sofa-fact": {
    display: "grid",
    gap: space.detail,
    color: "var(--colors-ink)",
    background: "#ece7ff",
    width: "100%",
    borderRadius: ".85em",
    padding: `${space.tight} ${space.item}`,
    fontSize: ".94em",
    overflowWrap: "anywhere"
  },
  ".sofa-voted": {
    display: "grid",
    gap: space.item,
    width: "100%",
    padding: space.inset,
    borderRadius: "1.1em",
    background: "#ddfaed"
  },
  ".sofa-voted div": {
    display: "flex",
    gap: space.tight,
    justifyContent: "center",
    flexWrap: "wrap"
  },
  ".sofa-voted span, .sofa-poll strong > span": {
    display: "inline-flex",
    alignItems: "center",
    gap: space.tight,
    maxWidth: "100%",
    textWrap: "balance",
    overflowWrap: "anywhere"
  },
  ".sofa-voted span": {
    padding: ".4em .72em",
    borderRadius: ".8em",
    fontWeight: "700",
    fontSize: ".86em",
    background: "#ffffffd9"
  },
  ".sofa-voted strong": {
    color: "#136952",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    gap: space.tight
  },
  ".sofa-voted strong svg": { width: "1.15em", height: "1.15em", flex: "none" },
  ".sofa-poll > span": { fontSize: ".91em", fontWeight: "600" },
  ".sofa-poll strong": {
    "--subject-size": "1.625em",
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: `${space.detail} ${space.item}`,
    color: "#5730cc",
    lineHeight: "1.18"
  },
  ".sofa-fact": {
    textAlign: "left",
    padding: `${space.item} ${space.inset}`,
    background: "#fffaec",
    boxShadow: "0 .15em #ecd7ad, 0 .34em .5em #8459b31a",
    gap: space.tight,
    fontWeight: "550"
  },
  ".sofa .sofa-fact p": { maxWidth: "none", textWrap: "pretty" },
  ".sofa-fact div": {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: `${space.tight} ${space.inset}`,
    fontSize: ".9em"
  },
  ".sofa-fact strong": { color: "#5730cb" },
  ".sofa-fact a": {
    color: "#4b27bc",
    textDecoration: "underline",
    textUnderlineOffset: ".15em"
  },
  ".sofa-fact a svg": { display: "inline-block", width: "1em", height: "1em", verticalAlign: "-.14em" },
  ".sofa-picks": {
    font: "650 .82em/1.2 var(--body)",
    display: "block",
    marginTop: space.detail,
    overflowWrap: "anywhere"
  },
  ".sofa-summary > .sofa-picks": {
    background: "#ffffffeb",
    borderRadius: "1em",
    padding: ".32em .7em",
    maxWidth: "100%"
  },
  ".sofa-option > span": { minWidth: "0" },
  ".sofa dialog": {
    color: "var(--colors-ink)",
    background: "#f5f2ff",
    border: "none",
    padding: "0",
    borderRadius: "1.55em",
    fontSize: "clamp(16px, 4vw, 19px)",
    boxShadow: "0 .35em 0 #c5b7f4, 0 1.2em 3em #2f196155"
  },
  ".sofa dialog::backdrop": {
    background: "#28105d75"
  },
  ".sofa dialog :focus-visible": {
    outlineColor: "#6139ed"
  },
  ".sofa dialog .sofa-link": {
    color: "#592fde",
    minHeight: "44px"
  },
  ".sofa-leave": {
    width: `min(100vw - 2 * ${space.gutter}, 23em)`,
    textAlign: "center"
  },
  ".sofa-leave h2": {
    margin: `${space.card} ${space.card} ${space.item}`
  },
  ".sofa-leave p": {
    margin: `0 ${space.card}`,
    color: "#615675"
  },
  ".sofa-actions": {
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    gap: space.inset,
    flexWrap: "wrap",
    margin: space.card
  },
  ".sofa-actions .sofa-cta": {
    paddingInline: space.inset,
    background: "#ff9a94",
    boxShadow: "0 .22em #c65065"
  },
  ".sofa-ballot": {
    width: `min(100vw - 2 * ${space.gutter}, 31em)`
  },
  ".sofa-ballot form": {
    display: "flex",
    flexDirection: "column",
    maxHeight: "min(88dvh, 52em)"
  },
  ".sofa-ballot header, .sofa-save": {
    flex: "none",
    padding: `${space.inset} ${space.card}`,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between"
  },
  ".sofa-ballot header": {
    background: "linear-gradient(130deg, #7757f1, #5d34cd)",
    color: "#fff"
  },
  ".sofa-ballot header button": {
    display: "grid",
    placeItems: "center",
    minWidth: "44px",
    height: "44px",
    borderRadius: "50%",
    background: "#eee7ff",
    color: "#5226cb"
  },
  ".sofa-ballot header button svg": { width: "24px", height: "24px" },
  ".sofa-vote-body": {
    padding: space.card,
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
    color: "var(--colors-muted)",
    marginTop: space.tight
  },
  ".sofa-counts, .sofa-categories": {
    display: "flex",
    flexWrap: "wrap",
    gap: space.item,
    marginTop: space.item
  },
  ".sofa-counts": {
    gap: space.tight,
    marginBottom: space.roomy
  },
  ".sofa-vote-body :is(button,input)": {
    borderRadius: ".86em",
    padding: `${space.tight} ${space.item}`,
    color: "var(--colors-ink)",
    background: "#fff",
    boxShadow: "0 .14em #d9cff4",
    minHeight: "48px",
    fontSize: ".96em",
    flex: "auto",
    border: "1px solid #d9cff4"
  },
  ".sofa-vote-body input": {
    minWidth: "0",
    width: "6.5em",
    paddingInline: space.tight,
    textAlign: "center",
    fontWeight: "700"
  },
  ".sofa-vote-body input::placeholder": {
    color: "#695882"
  },
  ".sofa-vote-body button[aria-pressed=true], .sofa-counts input:not(:placeholder-shown)": {
    borderColor: "#2ab191",
    background: "linear-gradient(#97f8d7, #5ee8c1)",
    boxShadow: "0 .14em #2ab191"
  },
  ".sofa-vote-body .sofa-counts button": {
    paddingInline: space.tight,
    minWidth: "44px"
  },
  ".sofa-categories button": {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    textWrap: "balance",
    overflowWrap: "anywhere",
    maxWidth: "100%",
    gap: space.tight
  },
  ".sofa-vote-body button:disabled": {
    opacity: ".55",
    boxShadow: "none"
  },
  ".sofa :is(.sofa-cta, .sofa-option, .sofa-categories button)": {
    transition: "transform .18s var(--spring), box-shadow .18s, background-color .18s"
  },
  ".sofa-categories button:enabled:active": {
    transform: "scale(.96)"
  },
  ".sofa-save": {
    borderTop: "1px solid #dfd4ff",
    gap: space.inset,
    background: "white"
  },
  ".sofa-save .sofa-link": {
    textDecoration: "underline",
    minHeight: "44px"
  },
  ".sofa-save .sofa-cta": { paddingInline: space.inset, flex: "1" },
  ".sofa-check": {
    fontSize: ".8em",
    position: "absolute",
    top: "-.42em",
    right: "-.32em",
    background: "#0c684e",
    color: "white",
    borderRadius: "50%",
    width: "1.34em",
    height: "1.34em",
    display: "grid",
    placeItems: "center",
    boxShadow: "0 0 0 2px #f5f2ff"
  },
  ".sofa-check svg": { width: "1em", height: "1em" },
  ".sofa-categories [aria-pressed=true]": { position: "relative" },
  "@media (hover: hover) and (pointer: fine)": {
    ".sofa :is(.sofa-cta, .sofa-option, .sofa-categories button):enabled:hover:not(:active)": {
      transform: "translateY(-.1em)",
      filter: "brightness(1.02)"
    }
  },

  // TV sizes are em-based so fitTV can scale unusually long question and answer sets together.
  ".sofa.tv .sofa-fact": {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.inset
  },
  ".sofa.tv .sofa-fact div": { flexShrink: "0", maxWidth: "52%" },
  ".sofa.tv .sofa-picks": {
    fontSize: ".78em"
  },
  ".sofa.tv .sofa-stage .sofa-guests": {
    fontSize: ".9em"
  },
  "@media (min-aspect-ratio: 11/10) and (min-width: 661px)": {
    "#app.sofa.tv": {
      ...tvSpacing,
      fontSize: "4.12vmin"
    },
    ".sofa.tv main": {
      padding: "4vh 5vw"
    },
    // Reserve the same rows while playing and when showing everyone's answers.
    ".sofa.tv .sofa-stage": { width: "100%", gap: ".61em" },
    ".sofa.tv .sofa-stage header": {
      gridTemplateColumns: "1fr minmax(0, 53%) 1fr"
    },
    ".sofa.tv .sofa-timer": {
      ...tile,
      display: "grid",
      justifySelf: "end",
      justifyItems: "center",
      minWidth: "5.5em",
      gap: ".22em",
      padding: ".35em .6em .42em",
      borderRadius: ".9em"
    },
    ".sofa.tv .sofa-seconds": {
      justifySelf: "center",
      border: "0",
      boxShadow: "none",
      padding: "0",
      background: "transparent",
      fontSize: "1.1em"
    },
    ".sofa.tv .sofa-track": { height: ".3em" },
    ".sofa.tv .sofa-stage h1": {
      fontSize: "1.78em",
      padding: ".35em .55em"
    },
    ".sofa.tv .sofa-summary": {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      width: "100%",
      gap: space.tight,
      minHeight: "3.1em"
    },
    ".sofa.tv .sofa-stage[data-started=false] .sofa-timer": { background: "transparent", boxShadow: "none", borderColor: "transparent" },
    ".sofa.tv .sofa-summary > .sofa-picks": { order: "1", flex: "0 1 100%", marginTop: "0" },
    ".sofa.tv .sofa-summary .sofa-status": { marginTop: "0" },
    ".sofa.tv .sofa-summary .sofa-guests": { flex: "none", maxWidth: "45%" },
    ".sofa.tv .sofa-summary .sofa-fact": {
      flex: "1",
      gap: space.tight,
      minWidth: "0",
      fontSize: ".9em",
      padding: ".45em .78em",
      lineHeight: "1.2"
    },
    ".sofa.tv .sofa-options": {
      gap: ".625em"
    },
    ".sofa.tv .sofa-option": {
      fontSize: "1.2em",
      padding: ".34em .68em",
      minHeight: "3.08em",
      gap: ".6em"
    },
    ".sofa.tv .sofa-option .sofa-picks": { marginTop: ".1em" },
    ".sofa.tv .sofa-option b": {
      width: "1.72em",
      height: "1.72em"
    },
    ".sofa.tv .sofa-lobby": {
      width: "100%"
    },
    ".sofa.tv .sofa-lobby .owl": { width: "5.75em" },
    ".sofa.tv .sofa-party": {
      gap: space.tight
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
      gap: space.inset
    },
    ".sofa-lobby .owl": {
      display: "none"
    },
    ".sofa-lobby .sofa-title": {
      margin: "0",
      fontSize: "2.5em"
    },
    ".sofa-invite": {
      width: "min(100%, 20em)"
    },
    ".sofa-invite a": {
      width: "min(100%, 30vh, 12em)"
    },
    ".sofa-stage": {
      gap: space.item
    },
    ".sofa-stage header": {
      gridTemplateColumns: "auto minmax(0, 1fr) auto",
      fontSize: ".88em",
      gap: space.tight,
      gridTemplateRows: "2.1em auto"
    },
    ".sofa-stage .sofa-track": { gridArea: "1 / 2" },
    ".sofa-stage .sofa-seconds": {
      gridArea: "1 / 3"
    },
    ".sofa-stage header .wordmark": { gridArea: "1 / 3", width: "7em" },
    ".sofa-heading": {
      gridColumn: "1 / -1",
      order: "1",
      fontSize: "1.14em"
    },
    ".sofa-topic:has(span + span)": { maxWidth: "min(100%, max(68vw, 10em))" },
    ".sofa-stage h1": {
      fontSize: "1.32em",
      padding: `${space.item} ${space.inset}`
    },
    ".sofa-options": {
      gridTemplateColumns: "minmax(0, 1fr)",
      gap: space.item
    },
    ".sofa .sofa-option": {
      minHeight: "3.2em",
      fontSize: "1em",
      padding: space.item
    },
    // Reserve one line of names inside a normal answer tile. Longer lists can still wrap.
    ".sofa.phone .sofa-option": {
      minHeight: `calc(2.125em + ${space.roomy})`,
      paddingBlock: space.tight
    },
    ".sofa.phone .sofa-intro:has(.sofa-cta) .owl": {
      width: "min(9.5em, 23vh)"
    },
    ".sofa .sofa-title": {
      fontSize: "min(2.92em, 13.2vw)"
    }
  },
  "@media (max-width: 660px) and (max-height: 700px)": {
    ".sofa-stage, .sofa-options": { gap: space.tight },
    ".sofa-stage h1": { fontSize: "1.2em", padding: space.item }
  }
});
