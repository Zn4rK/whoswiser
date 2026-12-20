import { useEffect, useRef, useState } from "react";
import { APP_NAME, CATEGORIES, RoomCodeSchema, TOPIC_INTRO_MS, type CategoryId } from "@whoswiser/shared";
import { wordmark } from "./ui/brand";
import { arrowUpIcon, checkIcon, svg } from "./ui/dom";
import { subjectIcon } from "./ui/subjects";
import { SubjectModel, TopicModels } from "./ui/topic-art";
import { arrow, FeatureHeading, ModeArt, phoneIcon, Playroom, tvIcon } from "./ui/playroom";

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
        {svg(<path d="M5 8h15M4 16h15M10 3 7 21M17 3l-3 18"/>)}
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
    <FeatureHeading mode="duel" title="Du har blivit utmanad på duell!"/>
    <button className="invite-code" onClick={copy} aria-label={"Kopiera duellkod " + code}>
      {code} {svg(<path d="M7 6V3h14v14h-3M3 7h13v14H3Z"/>, 2)}
    </button>
    {feedback && <span role="status">{feedback}</span>}
    <a className="sun-button" href={"whoswiser://join/" + code}>Öppna i appen {arrow}</a>
    <p>Logga in med Apple eller Google i appen. Du kan också välja <b>Duellkod</b> och skriva in koden ovan.</p>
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
  ["Hur hittar jag rumskoden?", "Välj Soffquiz i appen. Koden med sex tecken syns vid QR-koden på värdens mobil och på tv:n. Har du fått fem tecken är det en duellkod. Välj Duellkod i appen."],
  ["Kan vi spela utan Chromecast?", "Ja. Från iPhone kan ni välja Skärmdubblering i Kontrollcenter och ansluta till en AirPlay-tv. Ni kan också öppna tv-vyn i en webbläsare och ange rumskoden eller spela med bara mobilerna."],
  ["Hur väljer vi ämnen och antal frågor?", "Tryck på Rösta på quizet i lobbyn. Välj upp till tre favoriter eller Blandat och önska hur många frågor ni vill spela. Utan röster får ni tio blandade frågor."],
  ["Måste vi skanna koden igen för nästa omgång?", "Nej. När värden väljer Spela igen stannar alla kvar i rummet och ni får rösta på nytt."],
] as const;

/** A single local illustration of the reveal, with no room, clock or connection. */
function TelevisionExample() {
  const tv = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const screen = tv.current;
    if (!screen || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      screen.classList.add("shown");
      observer.disconnect();
    }, { threshold: .55 });
    observer.observe(screen);
    return () => observer.disconnect();
  }, []);
  return <div ref={tv} className="tv-example" aria-hidden="true">
    <div className="tv-bezel">
      <div className="tv-sample">
        <div className="sample-prompt">
          <span>{subjectIcon("Fordon och resor")} Under jord</span>
          Vilken stad fick världens första tunnelbana 1863?
        </div>
        <div className="sample-answer sample-hit">{checkIcon}<div>London<small>Alex</small></div></div>
        <div className="sample-answer"><b>B</b><div>New York</div></div>
        <div className="sample-answer"><b>C</b><div>Budapest</div></div>
        <div className="sample-answer"><b>D</b><div>Paris<small>Mira</small></div></div>
      </div>
    </div>
  </div>;
}

// Short examples keep the bank and its answer keys out of the landing page.
const examples: Record<CategoryId, string> = {
  geografi: "Öar och floder",
  "flaggor-och-huvudstader": "Flaggor och valutor",
  historia: "Romarriket och fredsslut",
  "kungligheter-och-makthavare": "Slott och drottningar",
  vetenskap: "Kemi och Nobelpris",
  rymden: "Planeter och galaxer",
  "teknik-och-uppfinningar": "Mobiler och uppfinnare",
  "kropp-och-knopp": "Hjärnan och skelettet",
  djur: "Kattdjur och dinosaurier",
  "natur-och-vader": "Vulkaner och moln",
  "sprak-och-ord": "Lånord och ortnamn",
  litteratur: "Fantasy och klassiker",
  "barn-och-unga": "Barnböcker och leksaker",
  "konst-och-design": "Måleri och museer",
  "mytologi-och-legender": "Asagudar och fabeldjur",
  musik: "Eurovision och festivaler",
  film: "Agenter och musikaler",
  "tv-serier": "Humor och deckare",
  sport: "Fotboll och vinter-OS",
  spel: "Schack och mobilspel",
  "mat-och-dryck": "Kryddor och bakverk",
  "foretag-och-varumarken": "Mode och elektronik",
  "vardag-och-traditioner": "Påsk och karneval",
  "fordon-och-resor": "Bilar och flygplatser",
};

function CategoryGuide() {
  const [open, setOpen] = useState(false);
  const [press, setPress] = useState<{ id: CategoryId; endsAt: number }>();
  const [expanded, setExpanded] = useState<CategoryId>();
  const selected = CATEGORIES.find(topic => topic.id === expanded);
  return <section className="topics bound">
    <TopicModels active={open}>
      <div className="topic-samples" aria-hidden="true">
        {(["geografi", "musik", "rymden", "sport", "vetenskap"] as const).map(id =>
          <div key={id}><SubjectModel category={id}/></div>)}
      </div>
      <h2>{format(questionCount)} frågor i {CATEGORIES.length} kategorier</h2>
      <p>Vilket är ditt bästa ämne?</p>
      <details onToggle={event => {
        setOpen(event.currentTarget.open);
        if (!event.currentTarget.open) { setPress(undefined); setExpanded(undefined); }
      }}>
        <summary>Utforska kategorierna</summary>
        <p>Tryck på ett ämne för att se exempel.</p>
        <ul>{CATEGORIES.map(({ id, sv }) => <li key={id}>
          <button type="button" aria-expanded={expanded === id}
            aria-label={`${sv}, ${format(__CATEGORY_TOTALS__[sv] ?? 0)} frågor`} onClick={() => {
            setExpanded(current => current === id ? undefined : id);
            setPress({ id, endsAt: performance.now() + TOPIC_INTRO_MS });
          }}>
            <SubjectModel category={id} endsAt={press?.id === id ? press.endsAt : undefined}/>
            <strong>{sv}</strong>
            <span>{format(__CATEGORY_TOTALS__[sv] ?? 0)} frågor</span>
            <small hidden={expanded !== id}>{examples[id]}</small>
          </button>
        </li>)}</ul>
        <div role="status" className="topic-announcement">
          {selected && `${selected.sv}. ${examples[selected.id]}.`}
        </div>
      </details>
    </TopicModels>
  </section>;
}

function GameInfo() {
  return <>
    <section className="bound modes" id="spel">
      <h2>Tre sätt att spela</h2>
      <div className="mode-list">
        {modes.map(({ id, name, label, text }) =>
          <article key={id} className={"mode mode-" + id}>
            <b>{label}</b><ModeArt mode={id}/>
            <h3>{name}</h3><p>{text}</p>
          </article>)}
      </div>
    </section>
    <section id="guide" className="guide bound">
      <div className="guide-copy">
        <h2>Så startar du ett soffquiz</h2>
        <ol>
          <li><h3>Välj Soffquiz i appen</h3><p>Öppna appen på iPhone eller Android. Välj om du vill spela själv eller bara leda quizet.</p></li>
          <li><h3>Visa frågorna på tv:n</h3><p>Anslut via Google Cast eller AirPlay. Ni kan också öppna <a href="/tv">tv-vyn</a> på en större skärm.</p></li>
          <li><h3>Bjud in och kör!</h3><p>Gästerna skannar QR-koden och röstar i mobilen. Bara du som är värd behöver appen.</p></li>
        </ol>
        <a className="open-app" href="whoswiser://home">{phoneIcon} Öppna appen {arrow}</a>
      </div>
      <TelevisionExample/>
    </section>
    <CategoryGuide/>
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
      {!invite && <Playroom/>}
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
          <h1>Soffquiz för<br/><em>hela gänget!</em></h1>
          <p>Skriv in rumskoden eller skanna QR‑koden på tv:n. Svara direkt i mobilen.</p>
          <JoinRoom/>
          <a className="how" href="#guide">{phoneIcon}{formerHost ? "Du startar rum i appen. Så gör du" : "Vill du vara värd? Så gör du"} {arrow}</a>
        </div>
        <Playroom interactive />
      </section>
    </div>
    <GameInfo/>
  </main>;
}
