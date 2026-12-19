import { useState } from "react";
import { RoomCodeSchema } from "@whoswiser/shared";
import { css } from "../styled-system/css";
import { mascot, wordmark } from "./ui/brand";
import { svg } from "./ui/dom";
import { subjectIcon } from "./ui/subjects";

const action = css({
  display: "flex", alignItems: "center", justifyContent: "center", gap: "12px",
  width: "100%", minHeight: "60px", borderRadius: "19px",
  fontSize: "22px", fontWeight: "700", color: "var(--colors-plum)", backgroundColor: "var(--colors-gold)",
  textDecoration: "none", boxShadow: "0 5px 0 #db8e17, 0 11px 20px #23095136",
  transition: "transform .18s var(--spring), box-shadow .18s",
  "&:hover": { transform: "translateY(-2px)" },
  "&:active": { transform: "translateY(4px)", boxShadow: "0 1px 0 #db8e17" },
  "& svg": { width: "24px" },
});
const link = css({
  display: "inline-flex", gap: "8px", alignItems: "center", justifyContent: "center",
  color: "var(--colors-cream)", fontWeight: "700", minHeight: "46px", fontSize: "clamp(16px,4.7vw,18px)",
  textDecoration: "none", "&:hover": { color: "var(--colors-gold)" }, "& svg": { width: "22px" },
});
const stack = css({
  display: "grid", gap: "16px", width: "min(100%, 364px)", margin: "0 auto",
});
const sheet = css({
  display: "grid", justifyItems: "center", gap: "clamp(16px,3.8vh,38px)",
  textAlign: "center", width: "min(100%, 560px)",
});
const codeStyle = css({
  backgroundColor: "var(--colors-cream)", color: "var(--colors-plum)", borderRadius: "19px", border: "none",
  width: "100%", minWidth: "0", height: "64px", paddingInline: "12px",
  boxShadow: "inset 0 3px 0 #2a13462b", fontWeight: "700", letterSpacing: ".18em",
  fontSize: "28px", textAlign: "center", fontFamily: "var(--body)",
  "&::placeholder": { color: "#72678c", letterSpacing: "0", fontSize: "22px" },
});

function JoinRoom() {
  const [code, setCode] = useState("");
  const [error, setError] = useState(false);
  return <>
    <form className={stack} onSubmit={event => {
      event.preventDefault();
      const parsed = RoomCodeSchema.safeParse(code);
      if (parsed.success) location.assign("/play/" + parsed.data);
      else setError(true);
    }}>
      <input className={codeStyle} aria-label="Rumskod" placeholder="Skriv rumskod" maxLength={6} autoComplete="off"
        spellCheck={false} autoCapitalize="characters" enterKeyHint="go" value={code}
        aria-invalid={error} aria-describedby={error ? "error" : undefined}
        onChange={event => { setError(false); setCode(event.target.value.toUpperCase().replace(/\s/g, "")); }} />
      {error && <p id="error" role="alert">Ange de sex tecknen som visas på tv:n.</p>}
      <button className={action}>Gå med i quizet {svg(<path d="M4 12h16m-7-7 7 7-7 7" />)}</button>
    </form>
    <nav className={css({ display: "flex", gap: "clamp(22px,8vw,46px)", alignItems: "center" })}>
      <a className={link} href="/host">{svg(<><circle cx="12" cy="12" r="9"/><path d="M8 12h8m-4-4v8"/></>, 2.2)}Starta quiz</a>
      <a className={link} href="/tv">{svg(<path d="M5 5h14q3 0 3 3v7q0 3-3 3H5q-3 0-3-3V8q0-3 3-3ZM9 21h6"/>, 2.2)}Visa på tv</a>
    </nav>
  </>;
}

function Invitation({ code }: { code: string }) {
  const [feedback, setFeedback] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setFeedback("Koden är kopierad!");
    } catch {
      setFeedback("Ange koden i appen.");
    }
  }
  return <section className={stack}>
    <button className={codeStyle} onClick={copy} aria-label={"Kopiera duellkod " + code}>
      {code} <span className={css({ display: "inline-block", width: "20px", verticalAlign: "middle" })}>
        {svg(<path d="M7 6V3h14v14h-3M3 7h13v14H3Z"/>, 2)}
      </span>
    </button>
    {feedback && <span role="status">{feedback}</span>}
    <a className={action} href={"whoswiser://join/" + code}>Öppna i appen</a>
    <p>Du kan också välja <b>Ange duellkod</b> i appen och skriva in koden ovan.</p>
    <a className={link} href="/">Till soffquiz</a>
  </section>;
}

// Keep the middle of the screen quiet so the room code stays legible at a distance.
const doodles = [
  ["rymden", "16%", "18%", "-22deg"], ["musik", "77%", "22%", "15deg"],
  ["geografi", "7%", "51%", "-20deg"], ["film", "87%", "48%", "19deg"],
  ["djur", "19%", "79%", "12deg"], ["vetenskap", "76%", "74%", "21deg"],
] as const;

export function Landing({ invite, invalid, offline }: { invite?: string; invalid?: boolean; offline?: boolean }) {
  const message = offline ? "Det gick inte att ladda quizet." : invalid ? "Duellkoden i länken är ogiltig."
    : invite ? "Du har blivit utmanad på duell!" : "Frågorna på tv:n. Svaren i mobilen.";
  return <main className={css({
    minHeight: "100dvh", display: "grid", placeItems: "center", position: "relative",
    overflow: "hidden", isolation: "isolate", padding: "max(32px,var(--safe-top)) 22px max(24px,var(--safe-bottom))",
    background: "radial-gradient(ellipse at 50% 24%, #8055ff 0%, #5931d9 48%, #331187 100%)",
    "&::before": { content: '""', position: "absolute", inset: "0", zIndex: "-1",
      background: "radial-gradient(#fff2 1.4px,transparent 1.6px) 0 0/32px 32px",
      maskImage: "linear-gradient(90deg,black,transparent 36% 64%,black)" },
  })}>
    <div aria-hidden="true" className={css({
      display: "none", "@media (min-width: 800px)": { display: "block" }, position: "absolute", inset: "0", zIndex: "-1",
      fontSize: "clamp(34px,4.7vw,88px)", color: "#e0d1ff38", pointerEvents: "none",
    })}>
      {doodles.map(([topic, left, top, rotate]) =>
        <span key={topic} style={{ position: "absolute", left, top, rotate }}>{subjectIcon(topic)}</span>)}
    </div>
    <div className={sheet}>
      <header className={css({
        display: "grid", gap: "12px", justifyItems: "center",
        "& .owl": { width: "clamp(100px,min(27svh,51vw),256px)", marginBottom: "4px" },
      })}>
        {mascot()}
        <h1 className={css({ fontSize: "clamp(38px, 12vw, 78px)", lineHeight: "1", textShadow: "0 4px 0 #33178280" })}>{wordmark()}</h1>
        <p className={css({ fontSize: "clamp(17px, 4.7vw, 22px)", color: "#f0ebff" })}>{message}</p>
      </header>
      {offline || invalid ? <a href={offline ? location.href : "/"} className={link}>{offline ? "Försök igen" : "Till soffquiz"}</a>
        : invite ? <Invitation code={invite} /> : <JoinRoom />}
    </div>
  </main>;
}
