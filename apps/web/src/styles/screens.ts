import { defineGlobalStyles } from "@pandacss/dev";

export const screens = defineGlobalStyles({
  ".home, .onboarding": {
    "--violet": "#633ce7",
    "--accent": "#db5a39",
    "--mist": "#655b7d",
    "--paper": "var(--colors-cream)",
    "--dusk": "#fff",
    "--haze": "#e5dcff",
    color: "var(--colors-plum)",
    background: "radial-gradient(ellipse at 70% 8%, #fff2cc, transparent 40%), var(--paper)"
  },
  ":is(.home, .onboarding) .wordmark": {
    color: "var(--violet)"
  },
  ":is(.home, .onboarding) :focus-visible": {
    outlineColor: "#442aaf"
  },
  ":is(.home, .onboarding) .field": {
    color: "var(--ink)"
  },
  ":is(.home, .onboarding) .field:focus": {
    borderColor: "var(--violet)"
  },
  ":is(.home, .onboarding) .btn": {
    "--face": "var(--violet)",
    "--text": "white",
    "--side": "#4324ac"
  },
  ".field": {
    width: "100%",
    minHeight: "58px",
    padding: "12px 18px",
    border: "2px solid var(--haze)",
    borderRadius: "18px",
    background: "var(--dusk)",
    color: "var(--paper)",
    fontSize: "20px",
    fontWeight: "600",
    transition: "border-color 0.2s"
  },
  ".field::placeholder": {
    color: "var(--mist)",
    opacity: "0.6",
    fontWeight: "500"
  },
  ".field:focus": {
    outline: "none",
    borderColor: "var(--sun)"
  },
  ".onboarding": {
    gap: "12px",
    alignItems: "center",
    textAlign: "center"
  },
  ".welcome": {
    display: "grid",
    placeItems: "center",
    position: "relative",
    width: "100%",
    margin: "auto 0 0",
    padding: "14px 0 10px"
  },
  ".welcome .owl": {
    width: "min(57%, 25vh, 204px)"
  },
  ".welcome .owl::before": {
    content: "\"\"",
    position: "absolute",
    inset: "9% -5% -1%",
    borderRadius: "50%",
    background: "#ffcc44",
    boxShadow: "inset 0 -7px #f4a934",
    transform: "rotate(-12deg)",
    zIndex: "-1"
  },
  ".welcome .owl i:last-child": {
    background: "#ba9aff"
  },
  ".welcome .subject-icon": {
    position: "absolute",
    borderRadius: "33%",
    background: "var(--violet)",
    color: "white",
    boxShadow: "0 4px #432aa8",
    width: "1.6em",
    height: "1.6em",
    padding: ".3em",
    fontSize: "clamp(22px, 7vw, 29px)",
    bottom: "10%",
    left: "10%",
    rotate: "-16deg"
  },
  ".welcome .subject-icon:nth-child(3)": {
    background: "var(--colors-mint)",
    color: "var(--ink)",
    boxShadow: "0 4px #198664",
    top: "12%",
    left: "2%",
    rotate: "14deg"
  },
  ".welcome .subject-icon:nth-child(4)": {
    left: "auto",
    right: "3%",
    bottom: "19%",
    background: "#ff9688",
    boxShadow: "0 4px #de5f59",
    color: "var(--ink)",
    rotate: "17deg"
  },
  ".onboarding .wordmark": {
    fontSize: "clamp(42px, 13vw, 57px)",
    margin: "4px 0 8px"
  },
  ".onboarding-title": {
    fontSize: "clamp(27px, 8vw, 34px)",
    textWrap: "balance",
    overflowWrap: "anywhere"
  },
  ".onboarding p": {
    textWrap: "balance"
  },
  ".onboarding-form": {
    display: "flex",
    flexDirection: "column",
    textAlign: "left",
    width: "100%",
    gap: "10px",
    padding: "13px 0 var(--edge)"
  },
  ".onboarding-form label": {
    fontWeight: "700"
  },
  ".onboarding-form:last-child, .join-sofa": {
    marginBottom: "auto"
  },
  ".join-sofa": {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: ".45em",
    minHeight: "48px",
    fontWeight: "700",
    color: "#5030c0",
    textDecoration: "none"
  },
  "@media (max-height: 660px)": {
    ".welcome .owl": {
      width: "16vh"
    },
    ".onboarding": {
      gap: "7px"
    },
    ".onboarding-form": {
      paddingTop: "5px"
    },
    ".onboarding .wordmark": {
      fontSize: "37px"
    }
  },
  "@media (prefers-reduced-motion: no-preference)": {
    ".welcome .owl": {
      animation: "fly-in .58s var(--spring)"
    },
    ".welcome .subject-icon": {
      animation: "fly-in .48s .12s both var(--spring)"
    },
    ".welcome .subject-icon:nth-child(3)": {
      animationDelay: ".18s"
    },
    ".welcome .subject-icon:nth-child(4)": {
      animationDelay: ".24s"
    },
    ":is(.tile, .pool-tile, .pool-mixed, .category-card, .skill-row) .subject-icon": {
      transition: "transform .24s var(--spring)"
    },
    ":is(.tile, .pool-tile, .pool-mixed, .category-card, .skill-row):is(:hover, :focus-visible) .subject-icon": {
      transform: "translateY(-2px) rotate(10deg) scale(1.11)"
    }
  },
  ".home": {
    gap: "18px"
  },
  ".home .wordmark": {
    fontSize: "33px"
  },
  ".tiles": {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "17px 12px"
  },
  ".tile": {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    alignItems: "start",
    gap: "6px",
    padding: "16px",
    borderRadius: "23px",
    textAlign: "left",
    transition: "translate .22s var(--spring), box-shadow .22s",
    boxShadow: "0 5px var(--side)"
  },
  ".tile:active": {
    translate: "0 5px",
    boxShadow: "0 0 var(--side)",
    transitionDuration: ".06s"
  },
  ".tile b": {
    fontSize: "clamp(25px, 7vw, 31px)"
  },
  ".tile > span": {
    fontSize: "16px",
    fontWeight: "600",
    lineHeight: "1.25"
  },
  ".tile--sun": {
    gridColumn: "1 / -1",
    minHeight: "175px",
    justifyContent: "center",
    "--side": "#4124a9",
    background: "repeating-radial-gradient(circle at 81% 32%, transparent 0 14px, #ffffff0f 15px 17px, transparent 18px 26px),     linear-gradient(110deg, #5b2fde 15%, #8857ff)",
    color: "white",
    padding: "22px",
    paddingRight: "39%"
  },
  ".tile--sun .owl": {
    position: "absolute",
    top: "-7%",
    right: "1%",
    width: "40%"
  },
  ".tile--sun .owl i:nth-of-type(2)": {
    left: "68%",
    top: "94%"
  },
  ".tile--sun .owl i:last-child": {
    left: "47%",
    top: "88%"
  },
  ".tile--sun b": {
    fontSize: "clamp(29px, 8.3vw, 36px)"
  },
  ".tile .tile-action": {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: "14px",
    gap: "10px",
    color: "var(--ink)",
    background: "#ffce49",
    boxShadow: "0 4px #ed9e19",
    padding: "11px 16px",
    font: "800 17px var(--display)",
    marginTop: "9px"
  },
  ".tile-action svg": {
    width: "19px",
    height: "19px"
  },
  ".tile--pool": {
    background: "var(--colors-gold)",
    "--side": "#e49b18"
  },
  ".tile--pool:last-child": {
    gridColumn: "1 / -1"
  },
  ".tile--room": {
    background: "var(--colors-mint)",
    "--side": "#198664"
  },
  ".tile > .subject-icon": {
    fontSize: "26px",
    rotate: "-9deg"
  },
  ".tile--room .subject-icon": {
    rotate: "7deg"
  },
  ".home :is(.profile-strip, .duel-group, .code-row)": {
    background: "white",
    boxShadow: "0 4px #e8dfd8",
    borderRadius: "18px",
    border: "1px solid #e8dfd8"
  },
  ".home .duel-group": {
    padding: "14px"
  },
  ".home .code-row": {
    padding: "10px",
    fontWeight: "700"
  },
  ".home .empty": {
    padding: "0",
    border: "0",
    textAlign: "center",
    textWrap: "balance"
  },
  ".home .code-row .field": {
    background: "#f9f6ff"
  },
  ".home .duel-row": {
    borderColor: "#f0eaff"
  },
  ".home .duel-row-text": {
    overflowWrap: "anywhere"
  },
  "@media (max-width: 364px)": {
    ".home, .onboarding": {
      "--gutter": "14px"
    },
    ".home .code-row": {
      gridTemplateColumns: "1fr 94px auto",
      gap: "5px"
    },
    ".home .code-row .btn": {
      paddingInline: "8px"
    },
    ".tile": {
      paddingInlineStart: "13px"
    }
  },
  ".code-row": {
    display: "grid",
    gridTemplateColumns: "1fr 96px auto",
    alignItems: "center",
    gap: "10px",
    fontSize: "15.5px"
  },
  ".field--code": {
    minHeight: "46px",
    padding: "6px 10px",
    borderRadius: "14px",
    textAlign: "center",
    textTransform: "uppercase",
    letterSpacing: "0.12em",
    fontSize: "18px"
  },
  ".field--code::placeholder": {
    letterSpacing: "0",
    textTransform: "none"
  },
  ".duel-lists": {
    display: "grid",
    gap: "22px"
  },
  ".duel-group h2": {
    marginBottom: "8px",
    fontSize: "15.5px",
    fontWeight: "600",
    color: "var(--mist)"
  },
  ".duel-row": {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    width: "100%",
    padding: "10px 0",
    textAlign: "left",
    borderTop: "1px solid var(--dusk)",
    transition: "transform 0.3s var(--spring)"
  },
  ".duel-row:active": {
    transform: "scale(0.975)"
  },
  ".duel-row-text": {
    display: "flex",
    flexDirection: "column",
    flex: "1",
    minWidth: "0",
    lineHeight: "1.25"
  },
  ".duel-row-text b": {
    fontSize: "18px",
    fontWeight: "700"
  },
  ".duel-row-text span": {
    fontSize: "14.5px"
  },
  ".duel-row-score": {
    fontSize: "26px",
    fontVariantNumeric: "tabular-nums"
  },
  ".pill": {
    padding: "5px 13px 6px",
    borderRadius: "999px",
    background: "var(--sun)",
    color: "var(--ink)",
    fontWeight: "700",
    fontSize: "15px"
  },
  ".empty": {
    padding: "18px 0",
    borderTop: "1px solid var(--dusk)"
  },
  ".home .demo-note": {
    marginTop: "auto",
    paddingTop: "8px"
  },
  ".duel-content": {
    display: "flex",
    flexDirection: "column",
    flex: "1"
  },
  ".versus": {
    display: "grid",
    gridTemplateColumns: "1fr auto 1fr",
    alignItems: "center",
    marginTop: "6px"
  },
  ".versus-player": {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "6px",
    fontWeight: "600",
    fontSize: "15.5px",
    minWidth: "0"
  },
  ".versus-score": {
    display: "flex",
    alignItems: "baseline",
    gap: "6px",
    fontSize: "76px",
    fontVariantNumeric: "tabular-nums"
  },
  ".versus-score i": {
    fontStyle: "normal",
    color: "var(--haze)",
    fontSize: "0.7em"
  },
  ".versus-score b": {
    fontWeight: "inherit",
    minWidth: "0.52em",
    textAlign: "center"
  },
  ".duel-headline": {
    marginTop: "22px",
    fontSize: "40px",
    textAlign: "center"
  },
  ".duel-headline.is-final": {
    fontSize: "58px"
  },
  ".duel-headline.is-win": {
    color: "var(--sun)"
  },
  ".duel-sub": {
    marginTop: "4px",
    textAlign: "center",
    fontSize: "15.5px"
  },
  ".board": {
    display: "grid",
    gap: "6px",
    margin: "22px 0 0",
    padding: "0",
    listStyle: "none"
  },
  ".board-row": {
    display: "grid",
    gridTemplateColumns: "auto minmax(0, 1fr) auto",
    alignItems: "center",
    gap: "10px",
    padding: "10px 12px",
    borderRadius: "18px"
  },
  ".board-row.is-current": {
    background: "var(--dusk)",
    boxShadow: "inset 0 0 0 1.5px var(--haze)"
  },
  ".board-marks": {
    display: "flex",
    gap: "6px"
  },
  ".board-marks--them": {
    justifyContent: "flex-end"
  },
  ".board-category": {
    justifySelf: "center",
    maxWidth: "100%",
    padding: "4px 12px 5px",
    borderRadius: "14px",
    background: "var(--stage)",
    color: "#fff",
    fontSize: "14.5px",
    fontWeight: "600",
    lineHeight: "1.2",
    textAlign: "center",
    textWrap: "balance",
    overflowWrap: "anywhere"
  },
  ".board-category .subject-icon, .skill-head .subject-icon, .profile-card .subject-icon": {
    margin: "-.12em .35em .08em 0",
    width: "1.18em",
    height: "1.18em"
  },
  ".board-row .board-category .subject-icon": {
    display: "grid",
    margin: "0 auto .12em"
  },
  ".board-row .board-category": {
    padding: "5px 8px"
  },
  ".board-category--empty": {
    background: "none",
    color: "var(--haze)",
    filter: "brightness(1.5)",
    whiteSpace: "nowrap"
  },
  "@media (max-width: 350px)": {
    ".board-row": {
      gap: "6px",
      padding: "10px 6px"
    },
    ".board-category": {
      padding: "4px 8px 5px",
      fontSize: "12.5px",
      hyphens: "auto",
      overflowWrap: "anywhere"
    }
  },
  ".duel-action": {
    marginTop: "auto",
    paddingTop: "24px",
    paddingBottom: "var(--edge)"
  },
  ".stack": {
    display: "grid",
    gap: "16px"
  },
  ".waiting": {
    display: "flex",
    justifyContent: "center",
    alignItems: "baseline",
    gap: "4px",
    padding: "16px",
    fontWeight: "600",
    fontSize: "18px",
    color: "var(--mist)"
  },
  ".dots": {
    display: "inline-flex",
    gap: "4px",
    marginLeft: "4px"
  },
  ".dots i": {
    width: "5px",
    height: "5px",
    borderRadius: "50%",
    background: "currentColor",
    animation: "dot 1.2s infinite var(--glide)"
  },
  ".dots i:nth-child(2)": {
    animationDelay: "0.15s"
  },
  ".dots i:nth-child(3)": {
    animationDelay: "0.3s"
  },
  ".invite": {
    display: "grid",
    gap: "16px",
    paddingBottom: "var(--edge)"
  },
  ".invite h2": {
    fontSize: "34px"
  },
  ".invite p": {
    marginTop: "-8px"
  },
  ".code-tiles": {
    display: "flex",
    justifyContent: "center",
    gap: "8px",
    margin: "4px 0 6px"
  },
  ".code-tile": {
    display: "grid",
    placeItems: "center",
    width: "54px",
    height: "66px",
    borderRadius: "14px",
    background: "var(--paper)",
    color: "var(--ink)",
    fontSize: "40px",
    fontStretch: "90%",
    boxShadow: "0 5px 0 #a59fd0"
  },
  ".pick-title": {
    margin: "2px 0 6px",
    fontSize: "52px"
  },
  ".category-cards": {
    display: "grid",
    gap: "20px",
    margin: "auto 0",
    padding: "24px 0"
  },
  ".category-card": {
    minHeight: "118px",
    padding: "20px 24px",
    borderRadius: "24px",
    background: "var(--stage)",
    boxShadow: "0 7px 0 color-mix(in oklab, var(--stage), #0a0624 48%)",
    color: "#fff",
    textAlign: "left",
    transition: "translate 0.32s var(--spring),     box-shadow 0.32s var(--spring)",
    display: "grid",
    gridTemplateColumns: "auto minmax(0, 1fr)",
    gap: "6px 15px",
    alignContent: "center",
    paddingInline: "clamp(14px, 4vw, 22px)"
  },
  ".category-card:active": {
    translate: "0 7px",
    boxShadow: "0 0 0 color-mix(in oklab, var(--stage), #0a0624 48%)",
    transitionDuration: "0.06s"
  },
  ".summary": {
    paddingTop: "calc(var(--safe-top) + 34px)"
  },
  ".summary-kicker": {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "6px 10px",
    color: "var(--mist)",
    fontSize: "15.5px"
  },
  ".summary-tally": {
    marginTop: "14px",
    fontSize: "54px"
  },
  ".summary-tally b": {
    fontWeight: "inherit",
    fontSize: "1.9em",
    color: "var(--sun)",
    marginRight: "0.08em"
  },
  ".summary-rows": {
    display: "grid",
    gap: "10px",
    margin: "30px 0 0",
    padding: "0",
    listStyle: "none"
  },
  ".summary-row": {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "14px 14px 14px 16px",
    borderRadius: "18px",
    background: "var(--dusk)"
  },
  ".summary-topic": {
    flex: "1",
    fontFamily: "var(--display)",
    fontStretch: "82%",
    fontWeight: "700",
    fontSize: "22px",
    lineHeight: "1.05"
  },
  ".summary-them": {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    paddingLeft: "12px",
    borderLeft: "1.5px solid var(--haze)"
  },
  ".summary-note": {
    marginTop: "18px"
  },
  ".join-body": {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "18px",
    margin: "auto 0",
    textAlign: "center"
  },
  ".join-body h1": {
    fontSize: "46px",
    textWrap: "balance"
  },
  ".pool-result, .pool-empty": {
    paddingTop: "calc(var(--safe-top) + 26px)"
  },
  ".pool-empty h1": {
    fontSize: "46px",
    margin: "16px 0 12px",
    textWrap: "balance"
  },
  ".pool-empty .board-category": {
    alignSelf: "flex-start"
  },
  ".pool-score": {
    marginTop: "6px",
    fontSize: "50px"
  },
  ".pool-score b": {
    fontWeight: "inherit",
    fontSize: "2.3em",
    color: "var(--sun)",
    marginRight: "0.06em"
  },
  ".pool-standing": {
    marginTop: "8px",
    fontSize: "18px",
    fontWeight: "500",
    textWrap: "pretty"
  },
  ".panel": {
    marginTop: "26px"
  },
  ".panel h2": {
    fontFamily: "var(--display)",
    fontStretch: "84%",
    fontWeight: "700",
    fontSize: "24px"
  },
  ".panel-sub": {
    fontSize: "15px"
  },
  ".histo": {
    display: "grid",
    gridTemplateColumns: "repeat(11, 1fr)",
    gap: "5px",
    height: "178px",
    marginTop: "30px"
  },
  ".histo-col": {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    minWidth: "0"
  },
  ".histo-track": {
    position: "relative",
    flex: "1",
    display: "flex",
    alignItems: "flex-end"
  },
  ".histo-stack": {
    position: "relative",
    width: "100%"
  },
  ".histo-stack i": {
    display: "block",
    height: "100%",
    borderRadius: "7px 7px 3px 3px",
    background: "var(--haze)",
    transformOrigin: "50% 100%"
  },
  ".histo-label": {
    textAlign: "center",
    fontSize: "14px",
    fontWeight: "600",
    color: "var(--mist)",
    fontVariantNumeric: "tabular-nums"
  },
  ".is-mine .histo-stack i": {
    background: "var(--sun)"
  },
  ".is-mine .histo-label": {
    color: "var(--sun)"
  },
  ".histo-flag": {
    position: "absolute",
    left: "50%",
    bottom: "calc(100% + 6px)",
    transform: "translate(-50%, 0)",
    padding: "2px 9px 3px",
    borderRadius: "9px",
    background: "var(--paper)",
    color: "var(--ink)",
    fontSize: "14px",
    fontWeight: "700"
  },
  ".histo-axis": {
    marginTop: "4px",
    textAlign: "center",
    fontSize: "14px"
  },
  ".share-rows": {
    display: "grid",
    gap: "14px",
    margin: "16px 0 0",
    padding: "0",
    listStyle: "none"
  },
  ".share-row": {
    display: "grid",
    gridTemplateColumns: "auto 1fr auto",
    alignItems: "center",
    columnGap: "12px",
    rowGap: "7px"
  },
  ".share-text": {
    display: "flex",
    flexDirection: "column",
    minWidth: "0",
    lineHeight: "1.22"
  },
  ".share-text b": {
    fontSize: "17px"
  },
  ".share-text span": {
    fontSize: "14.5px"
  },
  ".share-value": {
    fontFamily: "var(--display)",
    fontStretch: "84%",
    fontWeight: "700",
    fontSize: "20px",
    fontVariantNumeric: "tabular-nums"
  },
  ".share-bar": {
    gridColumn: "2 / -1",
    height: "6px",
    borderRadius: "3px",
    background: "var(--dusk)",
    overflow: "hidden"
  },
  ".share-bar i": {
    display: "block",
    height: "100%",
    borderRadius: "3px",
    background: "var(--mist)",
    transformOrigin: "0 50%"
  },
  ".pool-result .demo-note": {
    marginTop: "22px"
  },
  ".pool-actions": {
    display: "grid",
    gap: "16px",
    marginTop: "26px",
    paddingBottom: "var(--edge)"
  },
  ".report": {
    display: "grid",
    gap: "12px",
    paddingBottom: "var(--edge)"
  },
  ".report h2": {
    fontSize: "32px"
  },
  ".report > p": {
    marginTop: "-6px",
    fontSize: "15.5px"
  },
  ".report-reasons": {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px"
  },
  ".report-reason": {
    padding: "9px 15px 10px",
    borderRadius: "999px",
    border: "2px solid var(--haze)",
    fontWeight: "600",
    fontSize: "16.5px",
    color: "var(--paper)",
    transition: "transform 0.3s var(--spring),     background 0.15s,     border-color 0.15s"
  },
  ".report-reason:active": {
    transform: "scale(0.94)"
  },
  ".report-reason[aria-checked=\"true\"]": {
    background: "var(--sun)",
    borderColor: "var(--sun)",
    color: "var(--ink)"
  },
  ".report-note": {
    minHeight: "0",
    fontSize: "17px",
    fontWeight: "500",
    resize: "none",
    fontFamily: "inherit"
  },
  ".report-foot": {
    display: "flex",
    justifyContent: "space-between",
    marginTop: "-6px",
    fontSize: "13.5px",
    fontVariantNumeric: "tabular-nums"
  },
  ".profile-strip": {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    width: "100%",
    padding: "10px 12px 10px 10px",
    borderRadius: "20px",
    background: "var(--dusk)",
    textAlign: "left",
    transition: "transform 0.3s var(--spring)"
  },
  ".profile-strip:active": {
    transform: "scale(0.975)"
  },
  ".profile-strip svg": {
    width: "20px",
    height: "20px",
    flex: "none",
    color: "var(--mist)"
  },
  ".category-card > .subject-icon, .pool-tile > .subject-icon": {
    background: "var(--colors-cream)",
    color: "var(--stage)",
    borderRadius: "30%",
    padding: ".21em",
    width: "1.52em",
    height: "1.52em",
    boxShadow: "0 .11em #15063440",
    rotate: "-6deg"
  },
  ".category-card > .subject-icon": {
    gridRow: "span 2",
    alignSelf: "center",
    fontSize: "clamp(25px, 8vw, 33px)"
  },
  ".pool-tile > .subject-icon": {
    fontSize: "20px",
    marginBottom: "6px"
  },
  ":is(.category-card, .pool-tile):nth-child(even) > .subject-icon": {
    rotate: "6deg"
  },
  ".category-card b": {
    fontSize: "clamp(26px, 8.6vw, 36px)",
    hyphens: "auto",
    overflowWrap: "break-word"
  },
  ".category-card > span": {
    fontFamily: "var(--body)",
    fontSize: "15.5px",
    fontWeight: "600",
    opacity: "0.9"
  },
  ".profile-head": {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    marginTop: "4px"
  },
  ".profile-head h1": {
    fontSize: "40px"
  },
  ".profile-accuracy": {
    marginTop: "18px",
    fontSize: "44px"
  },
  ".profile-accuracy b": {
    fontWeight: "inherit",
    fontSize: "2.3em",
    color: "var(--sun)"
  },
  ".profile-cards": {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "12px",
    marginTop: "18px"
  },
  ".profile-card": {
    display: "flex",
    flexDirection: "column",
    gap: "5px",
    minWidth: "0",
    padding: "14px 14px 16px",
    borderRadius: "20px",
    background: "var(--stage)",
    boxShadow: "0 6px 0 color-mix(in oklab, var(--stage), #0a0624 48%)",
    fontSize: "14px",
    fontWeight: "600"
  },
  ".profile-card b": {
    fontSize: "clamp(20px, 6.4vw, 25px)",
    lineHeight: "1",
    hyphens: "auto",
    overflowWrap: "break-word"
  },
  ".profile-hint, .profile-empty": {
    marginTop: "18px"
  },
  ".profile-scopes": {
    display: "grid",
    gap: "2px",
    marginTop: "24px",
    color: "var(--mist)",
    fontSize: "15.5px"
  },
  ".profile-scopes b": {
    color: "var(--paper)",
    fontVariantNumeric: "tabular-nums"
  },
  ".skill-rows": {
    display: "grid",
    gap: "18px",
    margin: "16px 0 0",
    padding: "0",
    listStyle: "none"
  },
  ".skill-row": {
    display: "grid",
    gap: "6px",
    width: "100%",
    textAlign: "left",
    transition: "transform 0.3s var(--spring)"
  },
  ".skill-row:active": {
    transform: "scale(0.975)"
  },
  ".skill-head, .skill-foot": {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: "10px"
  },
  ".skill-head b": {
    fontSize: "17.5px",
    textAlign: "left",
    overflowWrap: "anywhere"
  },
  ".skill-head > :last-child": {
    flex: "none",
    whiteSpace: "nowrap"
  },
  ".skill-level": {
    fontSize: "20px",
    fontStretch: "84%",
    fontWeight: "700"
  },
  ".skill-track": {
    height: "12px",
    borderRadius: "6px",
    background: "var(--dusk)",
    overflow: "hidden"
  },
  ".skill-track i": {
    display: "block",
    height: "100%",
    borderRadius: "6px",
    background: "var(--stage)",
    filter: "brightness(1.25) saturate(1.1)",
    transformOrigin: "0 50%"
  },
  ".skill-foot": {
    fontSize: "14px"
  },
  ".is-unplayed .skill-head b": {
    color: "var(--mist)"
  },
  ".is-unplayed .skill-head span": {
    fontSize: "14px"
  },
  ".is-unplayed .skill-track": {
    height: "4px"
  },
  ".profile .demo-note": {
    marginTop: "22px"
  },
  ".pool-picker .pick-title": {
    marginTop: "0"
  },
  ".pool-mixed": {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    flex: "none",
    marginTop: "18px",
    padding: "18px 22px 20px",
    borderRadius: "24px",
    background: "var(--haze)",
    boxShadow: "0 6px 0 #1b1447",
    textAlign: "left",
    overflow: "hidden",
    transition: "translate 0.32s var(--spring),     box-shadow 0.32s var(--spring)"
  },
  ".pool-mixed:active": {
    translate: "0 6px",
    boxShadow: "0 0 0 #1b1447",
    transitionDuration: "0.06s"
  },
  ".pool-mixed b": {
    fontSize: "36px"
  },
  ".pool-mixed > span:not(.tile-bars)": {
    maxWidth: "min(22ch, 100% - 104px)",
    color: "var(--mist)",
    fontSize: "15.5px",
    fontWeight: "500",
    lineHeight: "1.3"
  },
  ".pool-mixed .subject-icon": {
    position: "absolute",
    right: "24px",
    top: "50%",
    translate: "0 -50%",
    rotate: "12deg",
    color: "var(--sun)",
    fontSize: "44px"
  },
  ".pool-heading": {
    margin: "26px 0 12px",
    fontSize: "15.5px",
    fontWeight: "600",
    color: "var(--mist)"
  },
  ".pool-tiles": {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "14px 12px",
    paddingBottom: "8px"
  },
  ".pool-tile": {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: "3px",
    minWidth: "0",
    minHeight: "118px",
    padding: "14px 14px 22px",
    borderRadius: "20px",
    background: "var(--stage)",
    boxShadow: "0 6px 0 color-mix(in oklab, var(--stage), #0a0624 48%)",
    color: "#fff",
    textAlign: "left",
    fontSize: "14px",
    fontWeight: "600",
    overflow: "hidden",
    transition: "translate 0.32s var(--spring),     box-shadow 0.32s var(--spring)"
  },
  ".pool-tile:active": {
    translate: "0 6px",
    boxShadow: "0 0 0 color-mix(in oklab, var(--stage), #0a0624 48%)",
    transitionDuration: "0.06s"
  },
  ".pool-tile b": {
    marginBottom: "auto",
    paddingBottom: "8px",
    fontSize: "clamp(20px, 6.4vw, 25px)",
    lineHeight: "0.98",
    hyphens: "auto",
    overflowWrap: "break-word"
  },
  ".pool-tile:last-child:nth-child(odd)": {
    gridColumn: "1 / -1",
    minHeight: "104px"
  },
  ".pool-tile-left": {
    opacity: "0.82"
  },
  ".pool-tile-skill": {
    position: "absolute",
    inset: "auto 0 0",
    height: "7px",
    background: "rgb(8 4 32 / 0.28)"
  },
  ".pool-tile-skill i": {
    display: "block",
    height: "100%",
    borderRadius: "0 4px 4px 0",
    background: "#fff",
    transformOrigin: "0 50%"
  },
  ".pool-tile.is-done, .pool-mixed.is-done": {
    filter: "saturate(0.45) brightness(0.8)"
  },
  ".pool-done": {
    fontWeight: "600",
    textWrap: "balance"
  },
  ".category-sheet": {
    display: "grid",
    gap: "12px",
    paddingBottom: "var(--edge)"
  },
  ".category-sheet .board-category": {
    justifySelf: "start"
  },
  ".category-sheet h2": {
    fontSize: "clamp(31px, 10.2vw, 40px)",
    hyphens: "auto",
    overflowWrap: "break-word"
  },
  ".category-sheet p": {
    margin: "-4px 0 6px"
  }
});
