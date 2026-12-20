import { useEffect, useState } from "react";
import { APP_NAME, CATEGORIES, RoomCodeSchema } from "@whoswiser/shared";
import { mascot, wordmark } from "./ui/brand";
import { arrowUpIcon, svg } from "./ui/dom";
import { subjectIcon } from "./ui/subjects";
import { arrow, ModeArt, phoneIcon, Playroom, ScreenWave, tvIcon } from "./ui/playroom";

declare const __CATEGORY_TOTALS__: Record<string, number>;
const format = (n: number) => n.toLocaleString("sv-SE");
const questionCount = Object.values(__CATEGORY_TOTALS__).reduce((sum, n) => sum + n, 0);
const nav = [["#spel", "Spellägen"], ["#guide", "Så spelar ni"], ["#fragor", "Vanliga frågor"]] as const;

function JoinRoom() {
  const [code, setCode] = useState("");
  const [error, setError] = useState(false);
  return <form className="join-room" onSubmit={event => {
    event.preventDefault();
    const parsed = RoomCodeSchema.safeParse(code);
    if (parsed.success) location.assign("/play/" + parsed.data);
    else setError(true);
  }}>
    <div className="join-bar">
      <label>
        {svg(<path d="M5 8h15M4 16h15M10 3 7 21M17 3l-3 18"/>, 2.8)}
        <input aria-label="Rumskod" placeholder="Rumskod" maxLength={6} autoComplete="off"
          spellCheck={false} autoCapitalize="characters" enterKeyHint="go" value={code}
          aria-invalid={error} aria-describedby={error ? "error" : undefined}
          onChange={event => { setError(false); setCode(event.target.value.toUpperCase().replace(/\s/g, "")); }} />
      </label>
      <button className="sun-button">Gå med i quizet {arrow}</button>
    </div>
    {error && <p id="error" role="alert">Ange de sex tecknen som visas på tv:n.</p>}
  </form>;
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
  return <>
    <h1>Du har blivit utmanad på duell!</h1>
    <button className="invite-code" onClick={copy} aria-label={"Kopiera duellkod " + code}>
      {code} {svg(<path d="M7 6V3h14v14h-3M3 7h13v14H3Z"/>, 2)}
    </button>
    {feedback && <span role="status">{feedback}</span>}
    <a className="sun-button" href={"whoswiser://join/" + code}>Öppna i appen {arrow}</a>
    <p>Logga in med Apple eller Google i appen. Du kan också välja <b>Ange duellkod</b> och skriva in koden ovan.</p>
    <a href="/">Till soffquiz</a>
  </>;
}

const modes = [
  { id: "sofa", name: "Soffquiz", label: "Upp till 100 spelare", text: "Rösta på ämnen, svara på mobilen och se vem som prickade rätt på tv:n." },
  { id: "duel", name: "Duell", label: "1 mot 1", text: "Utmana en vän i sex ronder. Ni turas om att välja kategori och får tre frågor per rond." },
  { id: "all", name: "Mot alla", label: "10 frågor", text: "Välj ditt bästa ämne eller kör blandat. Jämför resultat med andra som fått samma frågor." },
] as const;

const faq = [
  ["Behöver alla ladda ner appen?", "Bara den som startar och leder ett soffquiz behöver appen för iOS eller Android. Gästerna spelar direkt i webbläsaren utan konto. Duell och Mot alla spelar du i appen."],
  ["När behöver jag ett konto?", "För att spela dueller, lägga till vänner och chatta loggar du in med Apple eller Google i appen. Du kan spela Mot alla och Soffquiz som gäst."],
  ["Hur lägger jag till en vän?", "Välj Vänner i appen. Dela din vänkod med åtta tecken eller skriv in din kompis kod och skicka en vänförfrågan. När ni båda har sagt ja kan ni chatta och utmana varandra på duell."],
  ["Hur hittar jag rumskoden?", "Välj Soffquiz i appen. Koden med sex tecken syns under QR-koden på värdens mobil och på tv:n. Har du fått fem tecken är det en duellkod. Välj Ange duellkod i appen."],
  ["Kan vi spela utan Chromecast?", "Ja. Öppna tv-vyn i en webbläsare på en större skärm och ange rumskoden. Ni kan också spela med bara mobilerna."],
  ["Hur väljer vi ämnen och antal frågor?", "Tryck på Rösta på quizet i lobbyn. Välj upp till tre favoriter eller Blandat och önska hur många frågor ni vill spela. Utan röster får ni tio blandade frågor."],
  ["Måste vi skanna koden igen för nästa omgång?", "Nej. När värden väljer Spela igen stannar alla kvar i rummet och ni får rösta på nytt."],
] as const;

function GameInfo() {
  return <>
    <section className="bound modes" id="spel">
      <h2>Tre sätt att spela</h2>
      <div className="mode-list">
        {modes.map(({ id, name, label, text }) =>
          <article key={id} className={"mode mode-" + id}>
            <ModeArt mode={id}/><b>{label}</b>
            <h3>{name}</h3><p>{text}</p>
          </article>)}
      </div>
    </section>
    <section id="guide" className="guide bound">
      <div>
        <h2>Så startar du ett soffquiz</h2>
        <a className="open-app" href="whoswiser://home">{phoneIcon} Öppna appen {arrow}</a>
        <p>Öppna appen på din iPhone eller Android. Resten av gänget kan spela i webbläsaren.</p>
      </div>
      <ol>
        <li><h3>Välj Soffquiz i appen</h3><p>Ett rum skapas direkt. Du kan vara med och spela eller bara leda quizet.</p></li>
        <li><h3>Visa frågorna på tv:n</h3><p>Välj tv i appen med Google Cast eller öppna <a href="/tv">tv-vyn</a> på en större skärm.</p></li>
        <li><h3>Bjud in och kör!</h3><p>Låt alla skanna QR-koden och rösta på ämnen och antal frågor. Starta när alla är med.</p></li>
      </ol>
    </section>
    <section className="topics bound">
      <div className="topic-samples" aria-hidden="true">
        {(["geografi", "musik", "rymden", "sport", "vetenskap"] as const).map(id =>
          <div key={id}>{subjectIcon(id)}</div>)}
      </div>
      <h2>{format(questionCount)} frågor i {CATEGORIES.length} kategorier</h2>
      <p>Vilket är ditt bästa ämne?</p>
      <details>
        <summary>Utforska kategorierna</summary>
        <ul>{CATEGORIES.map(({ id, sv }) => <li key={id}>
          {subjectIcon(id)}<strong>{sv}</strong><span>{format(__CATEGORY_TOTALS__[sv] ?? 0)} frågor</span>
        </li>)}</ul>
      </details>
    </section>
    <section id="fragor" className="faq bound">
      <h2>Vanliga frågor</h2>
      {faq.map(([title, text]) => <details key={title}><summary>{title}</summary><p>{text}</p></details>)}
    </section>
    <footer><div className="bound">
      <a href="#start">{wordmark()}</a>
      <a href="/tv">{tvIcon} Visa på tv</a>
      <a href="/regler">Regler för vänner och chatt</a>
      <a href="/account/delete">Radera konto</a>
      <a href="#start">Till rumskoden {arrowUpIcon}</a>
    </div></footer>
  </>;
}

type LandingProps = { invite?: string; invalid?: boolean; offline?: boolean; formerHost?: boolean };

export function Landing({ invite, invalid, offline, formerHost }: LandingProps) {
  useEffect(() => {
    const target = location.hash.slice(1);
    if (target) document.getElementById(target)?.scrollIntoView();
  }, []);
  if (offline || invalid || invite) return <main className="front handoff">
    <section>
      {mascot()}
      <a href="/">{wordmark()}</a>
      {invite ? <Invitation code={invite}/> : <>
        <h1>{offline ? "Det gick inte att ladda quizet." : "Duellkoden i länken är ogiltig."}</h1>
        <a className="sun-button" href={offline ? location.href : "/"}>{offline ? "Försök igen" : "Till soffquiz"}</a>
      </>}
    </section>
  </main>;

  return <main className="front" id="start">
    <div className="showtime">
      <header className="bound">
        <a href="#start">{wordmark()}</a>
        <nav aria-label="Om spelet">{nav.map(([url, label]) => <a key={url} href={url}>{label}</a>)}</nav>
        <a className="show-tv" href="/tv">{tvIcon} Visa på tv</a>
      </header>
      <section className="hero bound" aria-label={APP_NAME}>
        <div className="pitch">
          <h1>Soffquiz för<br/><em>hela gänget!<svg aria-hidden="true" viewBox="0 0 400 28" preserveAspectRatio="none"><path fill="#ffc222" d="M5 18Q185-10 387 9Q413 17 386 20Q197 9 10 27Q-3 27 5 18"/></svg></em></h1>
          <p>Skriv in rumskoden eller skanna QR‑koden på tv:n. Du svarar direkt i mobilen.</p>
          <JoinRoom/>
          <a className="how" href="#guide">{phoneIcon}{formerHost ? "Du startar rum i appen. Så gör du" : "Vill du vara värd? Starta i appen"} {arrow}</a>
        </div>
        <Playroom/>
      </section>
      <ScreenWave/>
    </div>
    <GameInfo/>
  </main>;
}
