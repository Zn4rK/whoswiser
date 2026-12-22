import { defineGlobalStyles } from "@pandacss/dev";
import { answerFeedback, edge, golden, lip, panels, primaryAction, radius, raised, rays, space, sunshine, tvSpacing, typography } from "./theme";

const tile = {
  color: "var(--colors-ink)",
  background: "white",
  border: edge.light,
  boxShadow: lip,
};

export const sofa = defineGlobalStyles({
  "#app.sofa": {
    color: "var(--colors-ink)",
    background: "var(--background)",
    height: "100dvh",
    overflow: "auto",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    fontSize: "clamp(18px, 3.2vmin, 50px)"
  },
  ".sofa.phone .sofa-intro > .wordmark": { width: "min(68%, 14em)", marginBottom: space.tight },
  ".sofa.phone .sofa-intro .feature-heading": { marginBottom: space.detail },
  ".sofa.tv .sofa-aurora, .sofa.tv.sofa-lit::after": {
    position: "fixed",
    inset: "0",
    width: "100%",
    height: "100%",
    opacity: "1",
    objectFit: "cover",
    pointerEvents: "none",
    zIndex: "-2"
  },
  // The receiver activates sofa-lit only while visible, with motion enabled.
  // Keep the text, answer cards and QR above this layer even on older Cast devices.
  ".sofa.tv:not(.sofa-playing) .sofa-aurora": { opacity: "0" },
  ".sofa.tv.sofa-lit:not(.sofa-playing)::after": {
    content: "\"\"",
    background: [
      "radial-gradient(circle at 54% 84%, #fff7dac2, transparent 62vh)",
      "radial-gradient(circle at 40% 14%, #fffdf6d6, transparent 62vh)",
      "radial-gradient(circle at 84% 58%, #d8b5f08c, transparent 58vh)",
      "radial-gradient(circle at 16% 40%, #ffca849e, transparent 58vh)"
    ].join(", "),
    animation: "sofa-drift 16s linear infinite"
  },
  "@media (prefers-reduced-motion: no-preference)": {
    ".sofa-voted strong svg": {
      animation: "sofa-turn .32s var(--spring)"
    },
    ".sofa-stage.show-picks .sofa-picks, .sofa-board li, .sofa .arriving, .sofa dialog[open]": {
      animation: "sofa-in .24s var(--glide) backwards"
    },
    ".sofa-board li[data-step]": { animation: "podium-rise .5s var(--glide) backwards", transformOrigin: "bottom" },
    ".sofa-board li[data-step][data-place='2']": { animationDelay: ".1s" },
    ".sofa-board li[data-step][data-place='1']": { animationDelay: ".2s" },
    ".sofa-awards": { animation: "sofa-in .33s .5s var(--glide) backwards" },
    ".sofa-option.right b": { animation: "answer-hit .36s ease-out" },
    ".sofa-option .sofa-flash": { animation: "answer-flash .46s ease-out" },
    ".sofa-option.wrong b": { animation: "answer-miss .33s ease-out" },
    ".sofa-stage.just-picked .sofa-answer-note": { animation: "answer-note .18s ease-out" },
    ".sofa-finale .piece": {
      animation: "sofa-turn .4s var(--spring)"
    },
    ".sofa-guests span b": {
      animation: "sofa-pulse .48s ease-out"
    },
    ".sofa-stage.show-picks .sofa-fact, .sofa-stage.just-picked .sofa-fact": {
      animation: "sofa-in .28s var(--glide)"
    },
    ".sofa-timer circle:last-child": { transition: "stroke-dashoffset .1s linear" },
    ".sofa-timer.urgent::before": {
      content: "\"\"", gridArea: "1 / 1", width: "100%", height: "100%", borderRadius: "50%",
      border: ".1em solid currentColor", animation: "clock-pulse 1s ease-out 5", opacity: "0"
    },
    ".sofa-run": { animation: "sofa-turn .35s var(--spring)" }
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
  ".sofa :is(h1, h2)": {
    ...typography.heading,
    textWrap: "balance",
    overflowWrap: "anywhere"
  },
  ".sofa p": {
    lineHeight: "1.35",
    textWrap: "balance"
  },
  ".sofa :focus-visible": { outlineColor: "var(--colors-accent)" },
  ".sofa button": { ...typography.action, touchAction: "manipulation" },
  ".sofa .owl": { width: "min(10em, 28vh, 60vw)" },
  ".sofa .owl i": { backgroundColor: "var(--colors-gold)" },
  ".sofa .sofa-title": {
    width: "100%",
    position: "relative",
    fontSize: "2.92em",
    margin: "-.22em 0 .11em",
    overflowWrap: "normal"
  },
  ".sofa-title .wordmark": { width: "min(5.85em, 100%)", margin: "0 auto" },
  ".sofa-title small": {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: space.tight,
    marginTop: ".4em",
    color: "var(--colors-accent)", textTransform: "uppercase",
    ...typography.action, fontSize: ".38em", letterSpacing: ".15em"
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
    borderRadius: radius.panel,
    padding: space.card
  },
  ".sofa.phone :is(.sofa-card, .sofa-form)": { textAlign: "left", alignItems: "stretch" },
  ".sofa.phone .sofa-card p": { textWrap: "pretty" },
  ".sofa.phone .sofa-card > a": { alignSelf: "center", padding: space.tight },
  ".sofa.phone .sofa-card > .sofa-open-app": {
    ...typography.action, alignSelf: "stretch", display: "flex", gap: space.tight,
    minHeight: "48px", alignItems: "center", justifyContent: "center",
    color: "var(--colors-accent)", background: "var(--colors-mist)", borderRadius: radius.action,
    textDecoration: "none", transition: "transform .14s var(--spring)",
  },
  ".sofa-open-app svg": { width: "1.1em", height: "1.1em", flex: "none" },
  ".sofa-open-app:active": { transform: "scale(.98)" },
  ".sofa-welcome h2": { fontSize: "1.35em" },
  ".sofa-hint": { color: "var(--colors-muted)", fontSize: ".92em" },
  ".sofa.phone main": {
    flex: "0 0 auto",
    marginTop: "auto",
    paddingBottom: space.section
  },
  ".sofa.phone main:has(+ .sofa-notice)": { marginBottom: "auto" },
  // Keep the topic anchored when a private explanation or other players' names arrive.
  ".sofa.phone main:has(.sofa-stage)": { marginTop: "0", flex: "1 0 auto", alignItems: "start" },
  ".sofa-player-window": { minWidth: "0", maxWidth: "100%" },
  ".sofa.tv .sofa-player-window": { width: "100%", height: "2.1em", overflow: "hidden" },
  ".sofa.tv .sofa-roster .sofa-player-window": { fontSize: "1.1em" },
  ".sofa.tv .sofa-guests > span": { height: "2.24em", maxWidth: "100%" },
  ".sofa-guests": {
    position: "relative",
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: space.tight
  },
  ".sofa-guests > span": {
    ...typography.label,
    fontSize: ".9em",
    fontVariantNumeric: "tabular-nums",
    borderRadius: "2em",
    padding: ".4em .78em",
    whiteSpace: "nowrap",
    overflow: "hidden",
    maxWidth: "min(100%, 14em)",
    textOverflow: "ellipsis",
    background: "var(--colors-lilac)"
  },
  ".sofa-guests span[data-self=true]": { color: "white", background: "var(--colors-accent)" },
  ".sofa-stage .sofa-guests > span": {
    display: "inline-flex", alignItems: "center", gap: ".55em", padding: ".25em .32em .25em .78em"
  },
  ".sofa-guests .score-name": { overflow: "hidden", textOverflow: "ellipsis" },
  ".sofa-guests span b": {
    display: "inline-block", fontVariantNumeric: "tabular-nums", flexShrink: "0", minWidth: "1.65em",
    background: "#ffffffcc", color: "var(--colors-ink)", padding: ".18em .4em", borderRadius: "2em",
  },
  ".sofa-form": { width: "100%" },
  ".sofa-form label": { ...typography.heading, fontSize: "1.25em" },
  ".sofa-form .sofa-language": {
    ...typography.label, fontSize: ".92em", display: "flex", alignItems: "center", gap: space.tight, flexWrap: "wrap"
  },
  ".sofa-language select": {
    flex: "1 1 auto", fontFamily: "inherit", minHeight: "2.75em", padding: `0 ${space.item}`, fontSize: "1em", color: "var(--colors-ink)",
    background: "var(--colors-canvas)", borderRadius: radius.field, border: edge.light
  },
  ".sofa-form input": {
    textAlign: "left",
    background: "var(--colors-canvas)",
    fontSize: "1.2em",
    width: "100%",
    padding: space.item,
    borderRadius: radius.field,
    border: edge.light,
    fontWeight: "500"
  },
  ".sofa :is(.sofa-form, .sofa-custom) input:focus-visible": {
    borderColor: "var(--colors-accent)",
    outline: "1px solid var(--colors-accent)",
    outlineOffset: "0"
  },
  ".sofa-form input[maxlength='6']": {
    textAlign: "center", textTransform: "uppercase",
    letterSpacing: ".15em"
  },
  ".sofa-form input::placeholder": {
    fontWeight: "400",
    fontSize: ".85em",
    color: "var(--colors-muted)",
    textTransform: "none",
    letterSpacing: "0"
  },
  ".sofa-form button svg, .sofa footer > .sofa-cta svg": { width: "1.2em", height: "1.2em", flex: "none" },
  ".sofa-form button, .sofa footer > .sofa-cta": {
    display: "flex", justifyContent: "center", alignItems: "center", gap: space.tight,
    width: "100%", fontSize: "1em"
  },
  ".sofa .sofa-cta": {
    ...primaryAction,
    padding: `${space.inset} ${space.card}`
  },
  ".sofa .sofa-cta:disabled": { background: "var(--colors-edge)", color: "var(--colors-muted)", cursor: "default" },
  ".sofa .sofa-cta:enabled:active": {
    transform: "scale(.98)"
  },
  ".sofa .sofa-link": {
    color: "var(--colors-accent)",
    fontSize: ".9em",
    fontWeight: "600",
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
    color: "var(--colors-muted)",
    padding: `${space.tight} ${space.card}`,
    minHeight: "44px",
    ...typography.label
  },
  ".sofa-notice:not(:empty)": {
    position: "fixed",
    top: "var(--safe-top)",
    background: "var(--colors-ink)",
    color: "white",
    borderRadius: radius.field,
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
  ".sofa-roster": { padding: `${space.item} ${space.inset} ${space.inset}`, gap: space.item },
  ".sofa-roster > p": {
    display: "flex",
    gap: ".3em",
    alignItems: "center",
    ...typography.heading,
    fontSize: "1.15em"
  },
  ".sofa-roster > p > .piece": {
    width: "2.15em",
    height: "2.15em",
    objectFit: "contain"
  },
  ".sofa-invite": {
    gap: space.inset,
    ...panels.sofa,
    backgroundColor: "var(--colors-pink)",
    backgroundImage: ["radial-gradient(circle at 50% 50%, #ffffff3d, transparent 70%)", panels.sofa.backgroundImage].join(", "),
    boxShadow: raised,
    border: "none"
  },
  ".sofa-invite h2": {
    fontSize: "1.23em",
    lineHeight: "1.12",
    maxWidth: "16ch"
  },
  ".sofa-invite a": {
    display: "block",
    width: "min(100%, 44vh, 10.75em)",
    aspectRatio: "1",
    borderRadius: radius.action,
    background: "white"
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
    ...typography.number,
    fontSize: "1.8em",
    color: "var(--colors-ink)",
    justifySelf: "center",
    borderRadius: "2em",
    background: "white",
    padding: ".12em .65em .18em .8em",
    letterSpacing: ".15em"
  },

  // The prompt and answers occupy their final space from the first frame.
  ".sofa-stage": { width: "min(100%, 150vh)", gap: space.inset, position: "relative" },
  ".sofa-stage[data-started=false] :is(.sofa-paper, h1, .sofa-option, .sofa-timer > *, .sofa-status, .sofa-guests)": { opacity: "0" },
  ".sofa-question": {
    display: "grid",
    gridTemplateColumns: `${space.inset} minmax(0, 1fr) ${space.inset}`,
    textAlign: "left",
    width: "100%",
    alignItems: "center",
    isolation: "isolate"
  },
  ".sofa-paper": {
    gridArea: "2 / 1 / 5 / -1",
    alignSelf: "stretch",
    backgroundColor: "var(--colors-butter)",
    backgroundImage: "linear-gradient(135deg, #fff8e1, #ffebb4)",
    borderRadius: radius.panel,
    boxShadow: "inset 0 0 0 max(1.5px, .055em) #ffffff73, 0 max(2px, .07em) 0 #eacd85",
    zIndex: "-1"
  },
  ".sofa-stage header": {
    gridArea: "1 / 1 / auto / -1",
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) auto minmax(0, 1fr)",
    alignItems: "center",
    gap: space.tight,
    marginBottom: space.item
  },
  ".sofa-summary": { display: "contents" },
  ".sofa-stage header .wordmark": { width: "5.5em" },
  ".sofa-me": {
    display: "flex", alignItems: "center", justifySelf: "start", minWidth: "0",
    ...typography.action, fontVariantNumeric: "tabular-nums", gap: space.tight,
  },
  ".sofa-me span": {
    borderRadius: "50%", width: "2em", height: "2em", display: "grid", placeItems: "center",
    color: "var(--colors-ink)", textTransform: "uppercase", overflow: "hidden",
  },
  ".sofa-me b": { whiteSpace: "nowrap", fontSize: ".92em" },
  ".sofa-count": {
    color: "var(--colors-muted)",
    display: "flex",
    alignItems: "center",
    gap: ".4em",
    whiteSpace: "nowrap",
    ...typography.label,
    fontVariantNumeric: "tabular-nums"
  },
  ".sofa-count svg": { width: "1.48em", height: "1.48em", color: "var(--colors-accent)" },
  ".sofa-count b": { ...typography.number, fontSize: "1.48em", color: "var(--colors-ink)" },
  // The timer and lock reserve the same footprint, even when the owl appears.
  ".sofa-clock": {
    gridColumn: "3", justifySelf: "end", position: "relative",
    display: "flex", justifyContent: "flex-end", width: "100%", maxWidth: "5em"
  },
  ".sofa-clock .owl": {
    position: "absolute", left: "0", top: "50%", transform: "translateY(-50%)",
    width: "max(0px, 100% - 2.8em)", pointerEvents: "none"
  },
  ".sofa-timer, .sofa-closed": {
    flexShrink: "0",
    display: "grid",
    placeItems: "center",
    color: "var(--colors-accent)",
    width: "2.65em",
    height: "2.65em",
    fontVariantNumeric: "tabular-nums"
  },
  ".sofa-timer svg, .sofa-seconds": { gridArea: "1 / 1" },
  ".sofa-timer svg": { display: "block", width: "100%", height: "100%" },
  ".sofa-seconds": { ...typography.number, fontSize: "1.06em" },
  ".sofa-timer.urgent": { color: "#BC3429" },
  ".sofa-closed": { background: "var(--colors-mist)", border: edge.light, borderRadius: "50%" },
  ".sofa-closed svg": { width: "1.55em", height: "1.55em" },
  // Keep the chevron in the icon column if the topic needs its own row.
  // The text starts one icon and one gap from the edge in both rows.
  ".sofa-heading": {
    gridArea: "2 / 2",
    justifySelf: "start",
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    marginTop: space.inset,
    marginRight: space.inset,
    rowGap: space.detail,
    minWidth: "0",
    overflowWrap: "anywhere"
  },
  ".sofa-label": {
    ...typography.label,
    display: "flex",
    alignItems: "center",
    color: "#4b2d42",
    gap: space.tight,
    fontSize: ".85em",
    "--subject-size": "1.7em"
  },
  ".sofa-topic": {
    ...typography.action,
    fontSize: ".94em",
    position: "relative",
    maxWidth: "100%"
  },
  ".sofa-topic .subject-icon": {
    marginRight: space.tight,
    "--subject-size": "1.68em"
  },
  ".sofa-label + .sofa-topic": { paddingLeft: `calc(1.54em + ${space.tight})` },
  ".sofa-label + .sofa-topic::before": {
    content: '""',
    position: "absolute",
    top: ".6em",
    left: ".77em",
    width: ".38em",
    height: ".38em",
    borderTop: ".12em solid",
    borderRight: ".12em solid",
    color: "var(--colors-muted)",
    opacity: ".65",
    transform: "translate(-50%, -50%) rotate(45deg)"
  },
  ".sofa-topic span": {
    display: "inline-block",
    maxWidth: "100%"
  },
  ".sofa-stage h1": {
    ...typography.prompt,
    gridArea: "3 / 2 / auto / -2",
    color: "var(--colors-ink)",
    paddingBlock: `${space.item} ${space.card}`,
    fontSize: "clamp(1.35em, 5.4vmin, 2em)",
    textWrap: "pretty"
  },
  ".sofa-question h1:has(+ .sofa-answer-note)": { paddingBottom: space.item },
  ".sofa-answer-note": {
    gridArea: "4 / 2 / auto / -2",
    display: "grid",
    minWidth: "0",
    color: "#513440",
    borderTop: "1px solid #77481230",
    fontSize: "max(15px, .92em)",
    overflowWrap: "anywhere"
  },
  ".sofa-answer-note > div": { display: "grid", gap: space.tight, overflow: "hidden" },
  ".sofa-answer-note p:first-child": { marginTop: space.item },
  ".sofa-answer-note p:last-child": { marginBottom: space.inset },
  ".sofa-answer-note p": {
    display: "flex", gap: ".45em", alignItems: "flex-start", textWrap: "pretty",
  },
  ".sofa-answer-note svg": { width: "1.25em", height: "1.25em", flex: "none", marginTop: ".05em" },
  ".sofa-answer-note .sofa-elapsed": {
    ...typography.action, alignItems: "center", fontVariantNumeric: "tabular-nums", color: "var(--colors-accent)",
  },
  ".sofa-elapsed svg": { color: "var(--colors-accent)", marginTop: "0" },
  ".sofa-options": {
    display: "grid",
    width: "100%",
    gap: space.item,
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))"
  },
  ".sofa .sofa-option": {
    ...tile,
    borderRadius: radius.action,
    display: "flex",
    alignItems: "center",
    padding: `${space.item} ${space.inset}`,
    gap: space.item,
    minHeight: "3.5em",
    ...typography.answer,
    fontSize: "1.15em",
    textAlign: "left",
    overflowWrap: "anywhere"
  },
  ".sofa-option b": {
    position: "relative",
    background: "var(--colors-mist)",
    borderRadius: "50%",
    width: "1.92em",
    height: "1.92em",
    display: "grid",
    placeItems: "center",
    flex: "none"
  },
  ".sofa-option b svg": { width: "1.28em", height: "1.28em" },
  ".sofa-option b .sofa-flash": {
    position: "absolute", left: "-.36em", top: "-.36em", transformOrigin: "100% 100%",
    color: "#e39315", opacity: "0", pointerEvents: "none"
  },
  ".sofa-sr-only": {
    position: "absolute",
    width: "1px",
    height: "1px",
    overflow: "hidden",
    clipPath: "inset(50%)",
    whiteSpace: "nowrap"
  },
  ".sofa-option:disabled": { cursor: "default", opacity: "1" },
  // Give immediate feedback on touch-down. Only a confirmed choice can show a verdict.
  ".sofa .sofa-option:is(:enabled:active, .pending, .chosen:not(.right, .wrong))": answerFeedback.picked,
  ".sofa .sofa-option:enabled:active": { transform: "scale(.975)", transitionDuration: "45ms" },
  ".sofa .show-picks .sofa-option:not(.chosen, .right)": {
    background: "#ffffffd9", color: "var(--colors-muted)", boxShadow: "none"
  },
  ".sofa .show-picks .sofa-option:not(.chosen, .right, .has-picks)": {
    background: "#ffffffad", borderColor: "transparent"
  },
  ".sofa .sofa-option.right": answerFeedback.right,
  ".sofa .sofa-option.wrong": answerFeedback.wrong,
  ".sofa-option:is(:enabled:active, .pending, .right, .chosen, .wrong) b": {
    background: "var(--badge, var(--colors-ink))",
    color: "white"
  },
  ".sofa-response": {
    display: "flex", alignItems: "center", justifyContent: "center", gap: ".45em", minHeight: "2.5em"
  },
  ".sofa-run": {
    ...typography.action, fontSize: ".8em", padding: ".42em .68em", whiteSpace: "nowrap",
    background: "var(--colors-butter)", border: edge.tint, borderRadius: "2em", color: "#713d21"
  },
  ".sofa-flight": {
    position: "absolute", inset: "0", overflow: "hidden", pointerEvents: "none", zIndex: "2"
  },
  ".sofa-flight > *": { position: "absolute", left: "0", top: "0", opacity: "0" },
  ".sofa-point": {
    display: "grid", placeItems: "center", width: "2em", height: "2em", borderRadius: "50%",
    background: sunshine, color: "var(--colors-ink)", ...typography.number,
    border: ".1em solid #fff9db", boxShadow: "0 .13em 0 #e9b64d"
  },
  ".sofa-flight i": {
    width: ".75em", height: ".75em", background: "#f7b122",
    clipPath: "polygon(50% 0, 65% 35%, 100% 50%, 65% 65%, 50% 100%, 35% 65%, 0 50%, 35% 35%)"
  },
  ".sofa-flight i:nth-child(2n)": { background: "var(--colors-accent)", width: ".48em", height: ".48em" },
  ".sofa-status": {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: space.item,
    borderRadius: "2em",
    padding: ".32em .86em",
    background: "white",
    border: edge.light,
    ...typography.label,
    marginTop: ".12em"
  },
  ".sofa.phone .sofa-status:not([data-correct])": {
    padding: space.detail, color: "var(--colors-muted)", fontSize: ".92em", border: 0, background: "transparent"
  },
  ".sofa-status[data-correct]": {
    position: "relative", paddingLeft: "46px", ...typography.action
  },
  ".sofa-status .owl": {
    position: "absolute", width: "42px", left: "-4px", top: "50%", transform: "translateY(-50%)"
  },
  ".sofa-status[data-correct=true]": { background: "var(--colors-correct)", color: "#36551a", borderColor: "transparent" },
  ".sofa-status[data-correct=false]": { background: "var(--colors-incorrect)", color: "#922443", borderColor: "transparent" },
  ".sofa-board": {
    width: "min(100%, 24em)",
    gap: space.section,
  },
  ".sofa-finale": {
    display: "flex", alignItems: "center", gap: space.tight, width: "100%",
    padding: `${space.card} ${space.item}`, textAlign: "left",
    backgroundImage: ["linear-gradient(90deg, transparent 20%, #ffcf72 68%)", rays("18% 50%"), sunshine].join(", "),
    borderRadius: radius.panel, boxShadow: raised,
  },
  ".sofa-finale > div:last-child": { flex: "1", minWidth: "0" },
  ".sofa-finale .sofa-celebration": { position: "relative", width: "36%", aspectRatio: "1" },
  ".sofa-finale .sofa-celebration .owl": { width: "88%" },
  ".sofa-finale .piece": { position: "absolute", bottom: "0", right: "0", width: "45%" },
  ".sofa-finale p": { ...typography.action, fontSize: ".85em", color: "#713d21" },
  ".sofa-finale strong": { ...typography.label, fontSize: ".94em", fontVariantNumeric: "tabular-nums" },
  ".sofa-board h1": { ...typography.hero, fontSize: "1.74em", marginBlock: ".12em .17em", overflowWrap: "anywhere" },
  ".sofa-board ol": {
    width: "100%",
    margin: "0",
    padding: "0",
    display: "grid",
    gap: space.tight,
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))", alignItems: "end"
  },
  ".sofa-board ol[data-count='2']": { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
  ".sofa-board ol[data-count='1']": { gridTemplateColumns: "1fr" },
  ".sofa-board li": {
    listStyle: "none",
    display: "flex",
    alignItems: "center",
    gap: space.item,
    ...tile,
    padding: ".57em .8em",
    borderRadius: radius.field,
    ...typography.label,
    fontVariantNumeric: "tabular-nums",
    gridColumn: "1 / -1",
  },
  ".sofa-board li b": {
    width: "1.45em",
    height: "1.45em",
    display: "grid",
    placeItems: "center",
    borderRadius: "50%",
    color: "white",
    background: "var(--colors-accent)"
  },
  ".sofa-board li span": { flex: "1", textAlign: "left", overflowWrap: "anywhere" },
  ".sofa-board li[data-winner=true]": { ...golden, background: "linear-gradient(100deg, #fff4ca, #ffdb77)", borderColor: "#f4c160", boxShadow: "0 2px 0 #e9b64d" },
  ".sofa-board li[data-place='1'] b": { background: "var(--colors-ink)" },
  ".sofa-board li[data-place='2'] b": { background: "var(--colors-lilac)", color: "var(--colors-ink)" },
  ".sofa-board li[data-place='3'] b": { background: "var(--colors-pink)", color: "var(--colors-ink)" },
  ".sofa-board li.mine": { borderColor: "var(--colors-accent)" },
  ".sofa-board li.mine small": {
    backgroundColor: "var(--colors-accent)", color: "white", borderRadius: "2em",
    fontSize: ".78em", ...typography.action, padding: ".22em .58em",
  },
  ".sofa-board li[data-step]": {
    position: "relative", flexDirection: "column", justifyContent: "flex-end", gridColumn: "auto",
    gap: ".4em", padding: ".7em .2em", marginTop: ".65em", background: "#ffe6cb",
    minHeight: "6.4em", border: edge.tint, borderRadius: radius.field, boxShadow: "0 3px 0 #eab585"
  },
  ".sofa-board li[data-step][data-place='2']": {
    background: "linear-gradient(#f3eaff, #dfc5ff)", minHeight: "7.4em", boxShadow: "0 3px 0 #b599dc"
  },
  ".sofa-board li[data-step][data-place='1']": {
    background: "linear-gradient(#fff4ca, #ffdb77)", minHeight: "8.4em", boxShadow: "0 3px 0 #e9b64d"
  },
  ".sofa-board li[data-step] b": {
    position: "absolute", top: "-.65em", background: "var(--colors-ink)", color: "white", fontSize: "1.1em"
  },
  ".sofa-board li[data-step] span": {
    textAlign: "center", flex: "none", ...typography.action, fontSize: ".91em", paddingTop: ".6em", maxWidth: "100%"
  },
  ".sofa-board li[data-step] strong": { ...typography.number, fontSize: ".95em" },
  ".sofa-board li[data-step].mine": { borderColor: "var(--colors-accent)", paddingTop: "1.9em" },
  ".sofa-board li[data-step].mine small": { position: "absolute", top: "1.2em" },
  ".sofa-board ol[data-count='3'] li:nth-child(2)": { gridColumn: "1", gridRow: "1" },
  ".sofa-awards": { margin: "0", display: "grid", width: "100%", gap: space.tight, textAlign: "left" },
  ".sofa-awards > div": { ...tile, padding: ".75em 1em", borderRadius: radius.action, minWidth: "0" },
  ".sofa-awards dt": {
    color: "var(--colors-accent)", display: "flex", alignItems: "center", gap: ".45em",
    ...typography.action, fontSize: ".88em", marginBottom: ".25em"
  },
  ".sofa-awards dt svg": { width: "1.25em", height: "1.25em", fill: "currentColor" },
  ".sofa-awards dd": {
    margin: "0", display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: ".5em"
  },
  ".sofa-awards dd strong": { overflowWrap: "anywhere", ...typography.action },
  ".sofa-awards dd span": { flexShrink: "0", color: "var(--colors-muted)", fontSize: ".8em" },
  ".sofa-fact": {
    ...tile,
    display: "grid",
    width: "100%",
    borderRadius: radius.action,
    fontSize: ".94em",
    overflowWrap: "anywhere",
    textAlign: "left",
    padding: `${space.item} ${space.inset}`,
    gap: space.item
  },
  ".sofa .sofa-fact p": { minWidth: "0", maxWidth: "none", textWrap: "pretty" },
  ".sofa-fact div": {
    "--subject-size": "1.65em",
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.tight,
    fontSize: ".9em"
  },
  ".sofa-fact strong": {
    background: "var(--colors-mist)", color: "var(--colors-accent)",
    borderRadius: "2em", padding: ".17em .6em", ...typography.action,
  },
  ".sofa-fact div span": { color: "var(--colors-muted)", ...typography.label },
  ".sofa-fact div + a": { borderTop: edge.divider, width: "100%", paddingTop: space.item },
  ".sofa-fact a": {
    justifySelf: "start", fontSize: ".9em", textAlign: "left",
    color: "var(--colors-accent)",
    textDecoration: "underline",
    textUnderlineOffset: ".15em"
  },
  ".sofa-fact a svg": { display: "inline-block", width: "1em", height: "1em", verticalAlign: "-.14em" },
  ".sofa-picks": {
    ...typography.label,
    display: "flex",
    alignItems: "center",
    color: "var(--colors-ink)",
    gap: ".55em",
    fontSize: ".82em",
    marginTop: ".24em"
  },
  ".sofa-pick-window": { minWidth: "0", flex: "1" },
  ".sofa-pick-list": {
    position: "relative",
    display: "flex",
    flexWrap: "wrap",
    gap: ".28em"
  },
  ".sofa-pick": {
    display: "inline-flex",
    alignItems: "center",
    padding: ".14em .62em",
    borderRadius: "2em",
    background: "var(--colors-mist)",
    fontWeight: "600",
    lineHeight: "1.25",
    maxWidth: "100%",
    overflowWrap: "anywhere"
  },
  ".sofa-option.right .sofa-pick": { background: "white" },
  ".sofa .sofa-pick[data-self=true]": { color: "white", background: "var(--colors-accent)" },
  ".sofa-summary > .sofa-picks": {
    background: "#ffffffeb",
    borderRadius: "1em",
    padding: ".32em .7em",
    maxWidth: "100%",
    width: "fit-content"
  },
  ".sofa-missed": { flex: "none", color: "var(--colors-muted)" },
  // Reserve the first tag row, including its top gap. The text may wrap independently.
  ".sofa-option > span": { minWidth: "0", flex: "1", "--name-size": ".82em" },
  ".sofa.tv .sofa-option > span": { "--name-size": ".76em" },
  ".sofa-option .sofa-picks": { fontSize: "var(--name-size)" },
  ".sofa-option:not(.has-picks) > span": { marginBlock: "calc(var(--name-size) * 1.77 / 2)" },
  ".sofa.tv .sofa-pick-window": { height: "1.53em", overflow: "hidden" },
  ".sofa.tv .sofa-pick": { whiteSpace: "nowrap", flex: "none" },
  ".sofa dialog": {
    color: "var(--colors-ink)",
    background: "var(--colors-canvas)",
    border: edge.light,
    padding: "0",
    borderRadius: radius.panel,
    fontSize: "clamp(17px, 4vw, 19px)"
  },
  ".sofa dialog::backdrop": {
    background: "#29183775"
  },
  ".sofa dialog :focus-visible": {
    outlineColor: "var(--colors-accent)"
  },
  ".sofa dialog .sofa-link": {
    color: "var(--colors-accent)",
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
    color: "var(--colors-muted)"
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
    background: "var(--colors-coral)",
    color: "var(--colors-ink)"
  },
  ".sofa.phone .sofa-option": { transition: "transform .14s var(--spring)" },
  ".sofa :is(.sofa-cta, .sofa-vote-body button)": {
    transition: "transform .18s var(--spring), border-color .18s, background-color .18s"
  },
  "@media (hover: hover) and (pointer: fine)": {
    ".sofa :is(.sofa-cta, .sofa-option):enabled:hover:not(:active)": {
      transform: "translateY(-.1em)",
      filter: "brightness(1.02)"
    },
  },

  // TV sizes are em-based so fitTV can scale unusually long question and answer sets together.
  ".sofa.tv .sofa-status > svg": { width: "1.25em", height: "1.25em", flex: "none" },
  ".sofa.tv .sofa-fact": {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.inset
  },
  ".sofa.tv .sofa-fact div": { flexShrink: "0", gap: ".4em" },
  ".sofa.tv .sofa-fact[data-explained=true] div": { maxWidth: "55%" },
  ".sofa.tv .sofa-summary > .sofa-picks": { fontSize: ".78em" },
  ".sofa.tv .sofa-stage .sofa-player-window": {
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
    ".sofa.tv .sofa-question": {
      gridTemplateColumns: "1.2em minmax(0, 1fr) auto 1.2em"
    },
    ".sofa.tv .sofa-stage header": {
      gridArea: "2 / 3",
      display: "flex",
      gap: space.tight,
      margin: ".75em .38em 0 0"
    },
    ".sofa.tv .sofa-clock": { width: "4.85em" },
    ".sofa.tv .sofa-stage header .wordmark": { display: "none" },
    ".sofa.tv .sofa-heading": {
      marginTop: ".75em",
      fontSize: "1.1em"
    },
    ".sofa.tv .sofa-stage h1": {
      fontSize: "1.78em",
      paddingBlock: ".22em .55em",
      lineHeight: "1.13"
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
    ".sofa.tv .sofa-summary > .sofa-picks": {
      order: "1", width: "43%", marginTop: "0", display: "grid",
      gridTemplateColumns: "minmax(0, 1fr)", gap: ".22em", padding: ".18em .5em",
    },
    ".sofa.tv .sofa-summary .sofa-pick-list": { justifyContent: "center" },
    ".sofa.tv .sofa-summary .sofa-status": { marginTop: "0", color: "var(--colors-accent)", ...typography.action },
    // Two lines of explanation and the score bubbles fit in the reserved summary row.
    ".sofa.tv .sofa-summary .sofa-fact p": { lineHeight: "1.2" },
    // Match the AirPlay score badges. Give them the fact's unused space
    // before wrapping to another page, especially when there is no explanation.
    ".sofa.tv .sofa-stage .sofa-guests > span": { fontSize: ".87em", paddingInline: ".6em .26em", gap: ".34em" },
    ".sofa.tv .sofa-summary .sofa-player-window": { flex: "1 0 43%" },
    ".sofa.tv .sofa-stage:not(.show-picks) .sofa-summary .sofa-player-window": { flex: "1", minWidth: "0" },
    ".sofa.tv .sofa-summary .sofa-guests": { justifyContent: "flex-end" },
    ".sofa.tv .sofa-summary .sofa-fact": {
      flex: "0 1 auto", width: "fit-content", maxWidth: "55%",
      gap: space.tight,
      minWidth: "0",
      fontSize: ".9em",
      padding: ".4em .78em",
      lineHeight: "1.2"
    },
    ".sofa.tv .sofa-options": {
      gap: ".625em"
    },
    ".sofa.tv .sofa-option": {
      fontSize: "1.2em",
      padding: ".28em .68em",
      minHeight: "3.08em",
      gap: ".6em"
    },
    ".sofa.tv .sofa-option b": {
      width: "1.72em",
      height: "1.72em"
    },
    ".sofa.tv .sofa-lobby": {
      width: "100%"
    },
    ".sofa.tv .sofa-lobby .owl": { width: "6.4em" },
    ".sofa.tv .sofa-party .sofa-title": { fontSize: "2.85em" },
    ".sofa.tv .sofa-party .sofa-title small": { marginTop: ".42em", fontSize: ".32em" },
    ".sofa.tv .sofa-party": {
      gap: space.tight
    },
    ".sofa.tv .sofa-invite p b": {
      fontSize: "min(1.16em, 2.1vw)"
    },
    ".sofa.tv .sofa-board": {
      width: "100%", display: "grid", gridTemplateColumns: "37% minmax(0, 1fr)", gap: "0 4%",
    },
    ".sofa.tv .sofa-board > p": { gridColumn: "2", marginTop: ".5em", fontSize: ".82em" },
    ".sofa.tv .sofa-board ol": { fontSize: "1.17em" },
    ".sofa.tv .sofa-board ol:not([data-extra='0'])": { fontSize: "1em" },
    ".sofa.tv .sofa-board ol[data-extra='2']": { gridTemplateRows: "auto repeat(2, 2.25em)" },
    ".sofa.tv .sofa-board li:not([data-step]) span": { whiteSpace: "nowrap", minWidth: "max-content" },
    ".sofa.tv .sofa-board li:not([data-step])": { padding: ".3em .7em" },
    ".sofa.tv .sofa-board li[data-step]": { paddingInline: ".45em" },
    ".sofa.tv .sofa-board li[data-step] span": { fontSize: "1.06em" },
    ".sofa.tv .sofa-awards": {
      gridColumn: "1 / -1", marginTop: "1.15em", gridAutoFlow: "column", gridAutoColumns: "minmax(0, 1fr)", gap: "1em"
    },
    ".sofa.tv .sofa-awards > div": { padding: ".58em .85em" },
    ".sofa.tv .sofa-awards dd strong": { textWrap: "balance", minWidth: "0" },
    ".sofa.tv .sofa-finale": {
      gridRow: "1 / span 2", flexDirection: "column", textAlign: "center",
      padding: "1em", gap: ".25em",
      backgroundImage: ["linear-gradient(transparent 25%, #ffca6c 88%)", rays("50% 33%"), sunshine].join(", "),
    },
    ".sofa.tv .sofa-finale .sofa-celebration": { width: "min(68%, 6.9em)" },
    ".sofa.tv .sofa-board h1": { fontSize: "1.85em" },
  },
  "@media (min-aspect-ratio: 11/10) and (max-aspect-ratio: 3/2) and (min-width: 661px)": {
    ".sofa.tv .sofa-board ol[data-count='3'] li[data-step]": { paddingInline: ".24em" },
    ".sofa.tv .sofa-board ol[data-count='3'] li[data-step] span": { fontSize: "min(.88em, 2.28vw)" },
    ".sofa.tv .sofa-awards dd": { flexWrap: "wrap", rowGap: space.detail },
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
    ".sofa-stage h1": {
      fontSize: "1.28em"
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
    ".sofa.phone .sofa-option": {
      minHeight: `calc(2.125em + ${space.roomy})`,
      paddingBlock: space.tight
    },
    ".sofa .sofa-title": {
      fontSize: "min(2.92em, 13.2vw)"
    }
  },
  "@media (max-width: 360px)": {
    ".sofa-me": { fontSize: ".85em", gap: space.detail },
    ".sofa-count": { fontSize: ".9em", gap: space.detail },
    ".sofa.phone .sofa-stage header": { gap: space.detail },
  },
  "@media (max-width: 660px) and (max-height: 700px)": {
    ".sofa-stage, .sofa-options": { gap: space.tight },
    ".sofa-answer-note > div": { gap: space.detail },
    ".sofa-answer-note p:first-child": { marginTop: space.tight },
    ".sofa-answer-note p:last-child": { marginBottom: space.item },
    ".sofa.phone .sofa-intro": { gap: space.item },
    ".sofa.phone .sofa-card": { padding: space.inset },
    ".sofa.phone .sofa-intro .feature-heading": { gridTemplateColumns: "minmax(0, 1fr) 26%" },
    ".sofa-stage h1": { fontSize: "1.2em", paddingBlock: `${space.tight} ${space.inset}` }
  }
});
