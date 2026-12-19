import { defineGlobalStyles } from "@pandacss/dev";

export const play = defineGlobalStyles({
  ".play": {
    "--stage": "#1668dc",
    "--stage-deep": "color-mix(in oklab, var(--stage), #0a0624 48%)",
    background: "var(--stage)",
    color: "#fff",
    overflowX: "hidden",
    overflowY: "auto"
  },
  ".play-flood": {
    position: "absolute",
    inset: "0",
    zIndex: "0"
  },
  ".play-top, .play-body": {
    position: "relative",
    zIndex: "1"
  },
  ".pips": {
    display: "flex",
    gap: "6px",
    alignItems: "center"
  },
  ".pip": {
    width: "10px",
    height: "10px",
    borderRadius: "5px",
    background: "rgb(255 255 255 / 0.3)",
    transition: "width 0.5s var(--spring),     background 0.3s"
  },
  ".pip.is-current": {
    width: "26px",
    background: "rgb(255 255 255 / 0.55)"
  },
  ".pip.is-right": {
    background: "#fff"
  },
  ".pip.is-wrong": {
    background: "var(--stage-deep)"
  },
  ".pip.is-done": {
    background: "rgb(255 255 255 / 0.6)"
  },
  ".play-score": {
    display: "flex",
    alignItems: "baseline",
    gap: "6px",
    minWidth: "44px",
    justifyContent: "flex-end",
    fontSize: "15px"
  },
  ".play-score b": {
    display: "inline-block",
    fontFamily: "var(--display)",
    fontStretch: "80%",
    fontWeight: "800",
    fontSize: "30px",
    lineHeight: "1",
    fontVariantNumeric: "tabular-nums"
  },
  ".play-body": {
    flex: "1 0 auto",
    display: "flex",
    flexDirection: "column",
    minHeight: "0"
  },
  ".topic": {
    fontFamily: "var(--display)",
    fontStretch: "76%",
    fontWeight: "800",
    lineHeight: "0.92",
    letterSpacing: "-0.012em",
    transformOrigin: "0 0"
  },
  ".topic-line": {
    display: "block",
    whiteSpace: "nowrap",
    overflow: "hidden",
    padding: "0.1em 0.3em 0.16em 0",
    margin: "-0.1em 0 -0.16em"
  },
  ".topic-word": {
    display: "inline-block",
    marginRight: "0.22em",
    transformOrigin: "0 100%",
    willChange: "transform"
  },
  ".topic-rule": {
    display: "block",
    width: "1.7em",
    height: "0.13em",
    marginTop: "0.26em",
    borderRadius: "0.07em",
    background: "var(--sun)",
    transformOrigin: "0 50%"
  },
  ".play-subject": {
    display: "flex",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: ".45em",
    background: "#100d363d",
    padding: ".3em .75em",
    borderRadius: ".85em",
    fontWeight: "700",
    fontSize: "15px",
    marginTop: "4px"
  },
  ".play-subject .subject-icon": {
    color: "#ffdf78"
  },
  ".topic--small": {
    marginTop: "9px",
    fontSize: "27px",
    visibility: "hidden"
  },
  ".topic--big": {
    position: "absolute",
    left: "0",
    top: "24%",
    zIndex: "2",
    width: "100%"
  },
  ".topic-meta": {
    position: "absolute",
    left: "0",
    bottom: "calc(100% + 16px)",
    fontSize: "17px",
    fontWeight: "600",
    opacity: "0.86",
    fontFamily: "var(--body)",
    fontStretch: "100%",
    letterSpacing: "0",
    lineHeight: "1.3"
  },
  ".play-status": {
    position: "relative",
    height: "44px",
    marginTop: "10px",
    flex: "none"
  },
  ".timer": {
    position: "absolute",
    inset: "17px 0 auto",
    height: "9px",
    borderRadius: "5px",
    background: "rgb(8 4 32 / 0.26)",
    overflow: "hidden"
  },
  ".timer i": {
    display: "block",
    height: "100%",
    borderRadius: "5px",
    background: "#fff",
    transformOrigin: "0 50%"
  },
  ".stamp": {
    position: "absolute",
    left: "-2px",
    top: "3px",
    display: "flex",
    alignItems: "center",
    gap: "10px",
    transformOrigin: "10% 60%"
  },
  ".stamp b": {
    padding: "4px 13px 5px",
    borderRadius: "10px",
    fontFamily: "var(--display)",
    fontStretch: "80%",
    fontWeight: "800",
    fontSize: "25px",
    lineHeight: "1.05",
    color: "#fff",
    background: "var(--right)",
    boxShadow: "0 3px 0 var(--right-deep)",
    rotate: "-3deg"
  },
  ".stamp--wrong b": {
    background: "var(--wrong)",
    boxShadow: "0 3px 0 var(--wrong-deep)"
  },
  ".stamp span": {
    fontSize: "15px",
    fontWeight: "600",
    opacity: "0.9",
    fontVariantNumeric: "tabular-nums"
  },
  ".question": {
    marginTop: "4px",
    fontSize: "25px",
    fontWeight: "600",
    lineHeight: "1.2",
    letterSpacing: "-0.005em",
    textWrap: "balance"
  },
  ".question--short": {
    fontSize: "32px",
    lineHeight: "1.12"
  },
  ".question--medium": {
    fontSize: "27px"
  },
  ".answers": {
    marginTop: "auto",
    paddingTop: "18px",
    display: "flex",
    flexDirection: "column"
  },
  ".answer-slot": {
    paddingBottom: "16px",
    overflow: "visible"
  },
  ".answer": {
    "--face": "var(--paper)",
    "--side": "var(--stage-deep)",
    "--text": "var(--ink)",
    justifyContent: "space-between",
    minHeight: "62px",
    padding: "10px 14px 10px 20px",
    textAlign: "left",
    fontFamily: "var(--body)",
    fontStretch: "100%",
    fontWeight: "600",
    fontSize: "19.5px",
    lineHeight: "1.15"
  },
  ".btn.answer:disabled": {
    opacity: "1",
    transition: "none"
  },
  ".answer.is-picked": {
    "--face": "var(--sun)"
  },
  ".answer.is-right": {
    "--face": "var(--right)",
    "--side": "var(--right-deep)",
    "--text": "#fff"
  },
  ".answer.is-wrong": {
    "--face": "var(--wrong)",
    "--side": "var(--wrong-deep)",
    "--text": "#fff"
  },
  ".answer.is-right, .answer.is-wrong": {
    boxShadow: "inset 0 0 0 3px var(--paper),     0 var(--edge) 0 var(--side)"
  },
  ".answer-tail": {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    flex: "none"
  },
  ".answer-tail .avatar": {
    boxShadow: "0 0 0 2px var(--face)"
  },
  ".answer-icon": {
    display: "grid",
    placeItems: "center",
    width: "30px",
    height: "30px",
    borderRadius: "50%",
    background: "rgb(255 255 255 / 0.24)"
  },
  ".answer-icon svg": {
    width: "18px",
    height: "18px"
  },
  ".after": {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    paddingBottom: "4px"
  },
  ".fact": {
    fontSize: "17px",
    lineHeight: "1.32",
    fontWeight: "500",
    textWrap: "pretty"
  },
  ".source": {
    alignSelf: "flex-start",
    display: "inline-flex",
    gap: "5px",
    alignItems: "baseline",
    marginTop: "4px",
    padding: "4px 0",
    fontSize: "14px",
    color: "rgb(255 255 255 / 0.78)",
    textDecoration: "none"
  },
  ".source u": {
    textDecorationColor: "rgb(255 255 255 / 0.45)",
    textUnderlineOffset: "3px",
    color: "#fff"
  },
  ".after .btn": {
    marginTop: "14px"
  },
  ".stat": {
    display: "grid",
    gridTemplateColumns: "auto 1fr",
    alignItems: "center",
    columnGap: "9px",
    rowGap: "7px",
    marginTop: "6px",
    fontSize: "15.5px",
    fontWeight: "600"
  },
  ".level": {
    padding: "2px 9px 3px",
    borderRadius: "8px",
    background: "rgb(8 4 32 / 0.3)",
    fontSize: "13.5px",
    fontWeight: "700"
  },
  ".level--hard": {
    background: "var(--ink)",
    color: "var(--sun)"
  },
  ".stat-bar": {
    gridColumn: "1 / -1",
    height: "5px",
    borderRadius: "3px",
    background: "rgb(8 4 32 / 0.26)",
    overflow: "hidden"
  },
  ".stat-bar i": {
    display: "block",
    height: "100%",
    borderRadius: "3px",
    background: "#fff"
  },
  ".after-links": {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: "12px",
    marginTop: "2px"
  },
  ".after-links .source": {
    marginTop: "0",
    minWidth: "0"
  },
  ".flag": {
    display: "inline-flex",
    alignItems: "center",
    gap: "5px",
    flex: "none",
    padding: "6px 0 6px 8px",
    fontSize: "14px",
    color: "rgb(255 255 255 / 0.78)",
    transition: "transform 0.3s var(--spring)"
  },
  ".flag:active": {
    transform: "scale(0.92)"
  },
  ".flag:disabled": {
    opacity: "0.6"
  },
  ".flag svg": {
    width: "15px",
    height: "15px"
  }
});
