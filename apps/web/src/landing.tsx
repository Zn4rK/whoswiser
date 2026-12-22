import { useEffect, useRef, useState } from "react";
import { APP_NAME, CATEGORIES, RoomCodeSchema, TOPIC_INTRO_MS, type CategoryId } from "@whoswiser/shared";
import { useLocale, type Localize } from "./locale";
import { wordmark } from "./ui/brand";
import { checkIcon, svg } from "./ui/dom";
import { SiteFooter } from "./ui/site-footer";
import { subjectIcon } from "./ui/subjects";
import { SubjectModel, TopicModels } from "./ui/topic-art";
import { arrow, FeatureHeading, ModeArt, phoneIcon, Playroom, tvIcon } from "./ui/playroom";

declare const __CATEGORY_TOTALS__: Record<"sv" | "en", Record<string, number>>;

function JoinRoom() {
  const { t } = useLocale();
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
        <input aria-label={t("Rumskod", "Room code")} placeholder={t("Rumskod", "Room code")} maxLength={6} autoComplete="off"
          spellCheck={false} autoCapitalize="characters" enterKeyHint="go" value={code}
          aria-invalid={error} aria-describedby={error ? "error" : undefined}
          onChange={event => { setError(false); setCode(event.target.value.toUpperCase().replace(/\s/g, "")); }} />
      </label>
      <button className="sun-button">{t("Gå med i quizet", "Join quiz")} {arrow}</button>
    </div>
    {error && <p id="error" role="alert">{t("Ange de sex tecknen som visas på tv:n.", "Enter the six characters shown on the TV.")}</p>}
  </form>;
}

function Invitation({ code }: { code: string }) {
  const { t } = useLocale();
  const [feedback, setFeedback] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setFeedback(t("Koden är kopierad!", "Code copied!"));
    } catch {
      setFeedback(t("Ange koden i appen.", "Enter the code in the app."));
    }
  }
  return <>
    <FeatureHeading mode="duel" title={t("Du har blivit utmanad på duell!", "You’ve been challenged to a duel!")}/>
    <button className="invite-code" onClick={copy} aria-label={t("Kopiera duellkod ", "Copy duel code ") + code}>
      {code} {svg(<path d="M7 6V3h14v14h-3M3 7h13v14H3Z"/>, 2)}
    </button>
    {feedback && <span role="status">{feedback}</span>}
    <a className="sun-button" href={"whoswiser://join/" + code}>{t("Öppna i appen", "Open in app")} {arrow}</a>
    <p>{t(
      <>Logga in med Apple eller Google i appen. Du kan också välja <b>Duellkod</b> och skriva in koden ovan.</>,
      <>Sign in with Apple or Google in the app. You can also select <b>Duel code</b> and enter the code above.</>,
    )}</p>
    <a href="/">{t("Till soffquiz", "Back to Couch Quiz")}</a>
  </>;
}

const modes = (t: Localize) => [
  { id: "sofa", name: t("Soffquiz", "Couch Quiz"), label: t("Upp till 100 spelare", "Up to 100 players"), text: t("Rösta på ämnen, svara på mobilen och se vem som prickade rätt på tv:n.", "Vote on categories, answer on your phone and see who got it right on the TV.") },
  { id: "duel", name: t("Duell", "Duel"), label: t("1 mot 1", "1 vs 1"), text: t("Utmana en vän i sex ronder. Ni turas om att välja kategori och får tre frågor per rond.", "Challenge a friend to six rounds. Take turns picking a category and answer three questions per round.") },
  { id: "all", name: t("Mot alla", "Play Everyone"), label: t("10 frågor", "10 questions"), text: t("Välj ditt bästa ämne eller kör blandat. Jämför resultat med andra som fått samma frågor.", "Pick your best category or try Mixed. Compare your score with everyone who answered the same questions.") },
] as const;

const faq = (t: Localize) => [
  [t("Kan vi spela på olika språk?", "Can we play in different languages?"),
    t("Ja. Välj frågespråk i din profil eller när du går med på webben. Ni får samma frågor på svenska eller engelska. Tv:n följer värdens språk.",
      "Yes. Pick your question language in your profile or when joining on the web. You’ll get the same questions in English or Swedish. The TV uses the host’s language.")],
  [t("Behöver alla ladda ner appen?", "Does everyone need the app?"),
    t("Bara värden behöver appen. Har du den också? Välj Soffquiz och ange rumskoden. Du kan också skanna QR-koden och spela direkt i webbläsaren. Inget konto behövs för Soffquiz.", "Only the host needs the app. If you have it too, choose Couch Quiz and enter the room code. You can also scan the QR code and play in your browser. Couch Quiz works without an account.")],
  [t("När behöver jag ett konto?", "When do I need an account?"),
    t("För att spela dueller, lägga till vänner och chatta loggar du in med Apple eller Google i appen. Du kan spela Mot alla och Soffquiz som gäst.", "Sign in with Apple or Google in the app to play duels, add friends and chat. You can play Couch Quiz and Play Everyone as a guest.")],
  [t("Hur lägger jag till en vän?", "How do I add a friend?"),
    t("Välj Vänner i appen. Dela din vänkod med åtta tecken eller skriv in din kompis kod och skicka en vänförfrågan. När ni båda har sagt ja kan ni chatta och utmana varandra på duell.", "Open Friends in the app. Share your eight-character friend code or enter your friend’s code and send a friend request. Once you both accept, you can chat and challenge each other to a duel.")],
  [t("Hur hittar jag rumskoden?", "Where can I find the room code?"),
    t("De sex tecknen står vid QR-koden på värdens mobil och på tv:n. Skriv in dem under Soffquiz i appen eller här på webben. Har du fått fem tecken? Välj Duellkod i appen.", "Look for six characters next to the QR code on the host’s phone or TV. Enter them under Couch Quiz in the app or here on the website. If you have five characters, choose Duel code in the app.")],
  [t("Kan vi spela utan Chromecast?", "Can we play without Chromecast?"),
    t("Ja. Från iPhone kan ni välja Skärmdubblering i Kontrollcenter och ansluta till en AirPlay-tv. Ni kan också öppna tv-vyn i en webbläsare och ange rumskoden eller spela med bara mobilerna.", "Yes. On iPhone, select Screen Mirroring in Control Centre and connect to an AirPlay TV. You can also open the TV view in a browser and enter the room code, or just use your phones.")],
  [t("Hur väljer vi ämnen och antal frågor?", "How do we choose categories and the number of questions?"),
    t("Tryck på Rösta på quizet i lobbyn. Välj upp till tre favoriter eller Blandat och önska hur många frågor ni vill spela. Utan röster får ni tio blandade frågor.", "Tap Vote on the quiz in the lobby. Pick up to three categories or Mixed and vote for how many questions you’d like. With no votes, you get ten mixed questions.")],
  [t("Måste vi skanna koden igen för nästa omgång?", "Do we scan again for the next game?"),
    t("Nej. När värden väljer Spela igen stannar alla kvar i rummet och ni får rösta på nytt.", "No. When the host chooses Play again, everyone stays in the room and can vote again.")],
] as const;

/** A single local illustration of the reveal, with no room, clock or connection. */
function TelevisionExample() {
  const { t } = useLocale();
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
          <span>{subjectIcon("Fordon och resor")} {t("Under jord", "Underground")}</span>
          {t("Vilken stad fick världens första tunnelbana 1863?", "Which city opened the world’s first underground railway in 1863?")}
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
const examples: Record<CategoryId, [string, string]> = {
  geografi: ["Öar och floder", "Islands and rivers"],
  "flaggor-och-huvudstader": ["Flaggor och valutor", "Flags and currencies"],
  historia: ["Romarriket och fredsslut", "Ancient Rome and peace treaties"],
  "kungligheter-och-makthavare": ["Slott och drottningar", "Castles and queens"],
  vetenskap: ["Kemi och Nobelpris", "Chemistry and Nobel prizes"],
  rymden: ["Planeter och galaxer", "Planets and galaxies"],
  "teknik-och-uppfinningar": ["Mobiler och uppfinnare", "Phones and inventors"],
  "kropp-och-knopp": ["Hjärnan och skelettet", "The brain and the skeleton"],
  djur: ["Kattdjur och dinosaurier", "Big cats and dinosaurs"],
  "natur-och-vader": ["Vulkaner och moln", "Volcanoes and clouds"],
  "sprak-och-ord": ["Lånord och ortnamn", "Loanwords and place names"],
  litteratur: ["Fantasy och klassiker", "Fantasy and classics"],
  "barn-och-unga": ["Barnböcker och leksaker", "Children’s books and toys"],
  "konst-och-design": ["Måleri och museer", "Painting and museums"],
  "mytologi-och-legender": ["Asagudar och fabeldjur", "Norse gods and mythical beasts"],
  musik: ["Eurovision och festivaler", "Eurovision and festivals"],
  film: ["Agenter och musikaler", "Spies and musicals"],
  "tv-serier": ["Humor och deckare", "Comedy and crime"],
  sport: ["Fotboll och vinter-OS", "Football and the Winter Olympics"],
  spel: ["Schack och mobilspel", "Chess and mobile games"],
  "mat-och-dryck": ["Kryddor och bakverk", "Spices and pastries"],
  "foretag-och-varumarken": ["Mode och elektronik", "Fashion and electronics"],
  "vardag-och-traditioner": ["Påsk och karneval", "Easter and carnival"],
  "fordon-och-resor": ["Bilar och flygplatser", "Cars and airports"],
};

function CategoryGuide() {
  const { language, t, category, number } = useLocale();
  const totals = __CATEGORY_TOTALS__[language];
  const categories = CATEGORIES.filter(({ sv }) => totals[sv]);
  const questionCount = Object.values(totals).reduce((sum, n) => sum + n, 0);
  const count = (sv: string) => number.format(totals[sv] ?? 0) + t(" frågor", " questions");
  const example = (id: CategoryId) => t(...examples[id]);
  const [open, setOpen] = useState(false);
  const [press, setPress] = useState<{ id: CategoryId; endsAt: number }>();
  const [expanded, setExpanded] = useState<CategoryId>();
  const selected = CATEGORIES.find(topic => topic.id === expanded);
  return <section className="topics bound">
    <div className="topic-samples" aria-hidden="true">
      {["geografi", "musik", "rymden", "sport", "vetenskap"].map(id =>
        <div key={id}>{subjectIcon(id)}</div>)}
    </div>
    <h2>{number.format(questionCount)}{t(` frågor i ${categories.length} kategorier`, ` questions in ${categories.length} categories`)}</h2>
    <p>{t("Vilket är ditt bästa ämne?", "What’s your strongest category?")}</p>
    <TopicModels active={open}>
      <details onToggle={event => {
        setOpen(event.currentTarget.open);
        if (!event.currentTarget.open) { setPress(undefined); setExpanded(undefined); }
      }}>
        <summary>{t("Utforska kategorierna", "Explore categories")}</summary>
        <p>{t("Tryck på ett ämne för att se exempel.", "Tap a category for examples.")}</p>
        <ul>{categories.map(({ id, sv }) => <li key={id}>
          <button type="button" aria-expanded={expanded === id}
            aria-label={`${category(sv)}, ${count(sv)}`} onClick={() => {
            setExpanded(current => current === id ? undefined : id);
            setPress({ id, endsAt: performance.now() + TOPIC_INTRO_MS });
          }}>
            <SubjectModel category={id} endsAt={press?.id === id ? press.endsAt : undefined}/>
            <strong>{category(sv)}</strong>
            <span>{count(sv)}</span>
            <small hidden={expanded !== id}>{example(id)}</small>
          </button>
        </li>)}</ul>
        <div role="status" className="topic-announcement">
          {selected && `${category(selected.sv)}. ${example(selected.id)}.`}
        </div>
      </details>
    </TopicModels>
  </section>;
}

function GameInfo() {
  const { t } = useLocale();
  return <>
    <section className="bound modes" id="spel">
      <h2>{t("Tre sätt att spela", "Three ways to play")}</h2>
      <div className="mode-list">
        {modes(t).map(({ id, name, label, text }) =>
          <article key={id} className={"mode mode-" + id}>
            <b>{label}</b><ModeArt mode={id}/>
            <h3>{name}</h3><p>{text}</p>
          </article>)}
      </div>
    </section>
    <section id="guide" className="guide bound">
      <div className="guide-copy">
        <h2>{t("Så startar du ett soffquiz", "How to host a Couch Quiz")}</h2>
        <ol>
          <li><h3>{t("Välj Soffquiz i appen", "Choose Couch Quiz in the app")}</h3><p>{t("Skapa ett rum på iPhone eller Android. Välj om du vill spela själv eller bara leda quizet.", "Create a room on iPhone or Android. Choose whether to play along or just host.")}</p></li>
          <li><h3>{t("Visa frågorna på tv:n", "Show questions on the TV")}</h3><p>{t(
            <>Anslut via Google Cast eller AirPlay. Ni kan också öppna <a href="/tv">tv-vyn</a> på en större skärm.</>,
            <>Connect with Google Cast or AirPlay, or open the <a href="/tv">TV view</a> on a bigger screen.</>,
          )}</p></li>
          <li><h3>{t("Bjud in och kör!", "Invite your friends")}</h3><p>{t("Vännerna anger rumskoden i appen eller skannar QR-koden. Alla kan rösta innan ni börjar.", "Friends can enter the room code in the app or scan the QR code. Everyone can vote before you start.")}</p></li>
        </ol>
        <a className="open-app" href="whoswiser://home">{phoneIcon} {t("Öppna appen", "Open the app")} {arrow}</a>
      </div>
      <TelevisionExample/>
    </section>
    <CategoryGuide/>
    <section id="fragor" className="faq bound">
      <h2>{t("Vanliga frågor", "Frequently asked questions")}</h2>
      {faq(t).map(([title, text]) => <details key={title}><summary>{title}</summary><p>{text}</p></details>)}
    </section>
    <SiteFooter logo={wordmark()} tv={tvIcon}/>
  </>;
}

type LandingProps = { invite?: string; invalid?: boolean; offline?: boolean; formerHost?: boolean };

export function Landing({ invite, invalid, offline, formerHost }: LandingProps) {
  const { t } = useLocale();
  const nav = [["#spel", t("Spellägen", "Game modes")], ["#guide", t("Så spelar ni", "How to play")], ["#fragor", t("Vanliga frågor", "FAQ")]] as const;
  useEffect(() => {
    const target = location.hash.slice(1);
    if (target) document.getElementById(target)?.scrollIntoView();
  }, []);
  if (offline || invalid || invite) return <main className="front handoff">
    <section>
      {!invite && <Playroom/>}
      <a href="/">{wordmark()}</a>
      {invite ? <Invitation code={invite}/> : <>
        <h1>{offline ? t("Det gick inte att ladda quizet.", "Couldn’t load the quiz.") : t("Duellkoden i länken är ogiltig.", "This link has an invalid duel code.")}</h1>
        <a className="sun-button" href={offline ? location.href : "/"}>{offline ? t("Försök igen", "Try again") : t("Till soffquiz", "Back to Couch Quiz")}</a>
      </>}
    </section>
  </main>;

  return <main className="front" id="start">
    <div className="showtime">
      <header className="bound">
        <a href="#start">{wordmark()}</a>
        <nav aria-label={t("Om spelet", "About the game")}>{nav.map(([url, label]) => <a key={url} href={url}>{label}</a>)}</nav>
        <a className="show-tv" href="/tv">{tvIcon} {t("Visa på tv", "Show on TV")}</a>
      </header>
      <section className="hero bound" aria-label={APP_NAME}>
        <div className="pitch">
          <h1>{t("Soffquiz för", "Couch Quiz")}<br/><em>{t("hela gänget!", "for everyone!")}</em></h1>
          <p>{t("Skriv in rumskoden eller skanna QR‑koden på tv:n. Svara direkt i mobilen.", "Enter your room code or scan the QR code on the TV. Answer on your phone.")}</p>
          <JoinRoom/>
          <a className="how" href="#guide">{phoneIcon}{formerHost ? t("Du startar rum i appen. Så gör du", "How to start a room in the app") : t("Vill du vara värd? Så gör du", "Want to host? Here’s how")} {arrow}</a>
        </div>
        <Playroom interactive />
      </section>
    </div>
    <GameInfo/>
  </main>;
}
