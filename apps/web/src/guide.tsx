import { useEffect, type ReactNode } from "react";
import { APP_NAME } from "../../../packages/shared/src/config";
import { guideInfo, guideLink, type Guide } from "./site";
import { useLocale } from "./locale";
import { englishGuides } from "./guide-en";
import { SiteFooter } from "./ui/site-footer";
import { arrowOutIcon } from "./ui/dom";

const address = "support@whoswiser.com";
const contact = <a href={"mailto:" + address}>{address}</a>;

export type Section = { id: string; label: string; title: string; body: ReactNode };

const support: Section[] = [
  {
    id: "konto", label: "Konto", title: "Logga in och hitta din profil",
    body: <>
      <p>Öppna appen och välj <strong>Fortsätt med Apple</strong> eller <strong>Fortsätt med Google</strong>.
        Första gången väljer du ett spelarnamn. Har du redan spelat som gäst? Gå till <strong>Profil</strong> och
        öppna <strong>Konto och inloggning</strong> för att spara dina resultat på ett nytt konto.</p>
      <details>
        <summary>Varför saknas mina resultat?</summary>
        <p>Välj samma inloggningssätt och samma Apple- eller Google-konto som förra gången.
          Apple och Google ger separata spelkonton även om din e-postadress är densamma.
          En gästprofil finns bara tillgänglig på enheten där du skapade den.</p>
      </details>
      <details>
        <summary>Jag kommer inte tillbaka till spelet</summary>
        <p>Öppna appen och börja om med inloggningen. Slutför den i webbläsaren som appen öppnar
          och godkänn att den får öppna Who’s Wiser? igen. Om du håller på att radera kontot på
          webben behöver du stanna kvar i samma flik.</p>
      </details>
    </>,
  },
  {
    id: "duell", label: "Dueller", title: "Utmana en vän",
    body: <>
      <p>Ni behöver appen och varsitt konto. Logga in med Apple eller Google, välj <strong>Ny duell</strong>
        och dela inbjudan. Första ronden börjar när den andra spelaren har loggat in och tackat ja.</p>
      <p>Har du fått en inbjudan? Öppna länken på mobilen för att se hur du laddar ner appen.
        Om du bara har de fem tecknen kan du ange dem på <a href="/">startsidan</a>. När du är inloggad
        i appen väljer du <strong>Duellkod</strong> och anger koden. Inbjudan gäller i 48 timmar.</p>
      <details>
        <summary>Jag har en duellkod men kan inte ladda ner appen</summary>
        <p>Under den privata betan behöver du också en testinbjudan till TestFlight eller Google Play.
          Har du ingen testinbjudan kan du kontakta oss på {contact}.</p>
      </details>
      <details>
        <summary>Kan vi spela på olika språk?</summary>
        <p>Ja. Välj <strong>Frågornas språk</strong> under <strong>Profil</strong>. Med svenska och engelska i samma
          duell får ni samma frågor på varsitt språk. Vi väljer frågor som fungerar internationellt.
          Spelar ni båda på svenska kan ni även få frågor om svenska förhållanden.</p>
      </details>
      <details>
        <summary>Hur lägger jag till någon som vän?</summary>
        <p>Öppna <strong>Vänner</strong> och godkänn <a href="/regler">reglerna för vänner och chatt</a>.
          Dela din vänkod med åtta tecken. När den andra spelaren har skickat en förfrågan
          och du har godkänt den kan ni chatta och utmana varandra direkt.</p>
      </details>
    </>,
  },
  {
    id: "soffquiz", label: "Soffquiz", title: "Spela tillsammans på tv",
    body: <>
      <p>Värden väljer <strong>Soffquiz</strong> i appen och skapar ett rum.
        På en annan mobil väljer du <strong>Soffquiz</strong> och anger rumskoden med sex tecken.
        Bekräfta ditt namn så kan du rösta och svara direkt i appen. Du väljer frågespråk under <strong>Profil</strong>.</p>
      <p>Du kan också skanna QR-koden eller <a href="/play">ange rumskoden på webben</a>.
        Välj <strong>Öppna i appen</strong> eller skriv ditt namn och välj språk för att spela i webbläsaren.
        Tv:n följer värdens frågespråk.</p>
      <details>
        <summary>Hur väljer jag quiz eller skriver egna frågor?</summary>
        <p>Öppna <strong>Välj quiz</strong> i lobbyn som värd. Låt alla rösta eller välj <strong>Året 2026</strong>
          och ställ in hur många av de 50 frågorna ni vill spela. Fortsätt i samma rum så får ni nya frågor
          tills ni har sett alla 50.</p>
        <p>För att skapa ett eget quiz loggar du in med Apple eller Google i appen. Skriv en titel och upp till 20 frågor.
          Ge varje fråga fyra svarsalternativ, markera rätt svar och lägg gärna till en förklaring.</p>
        <p>Spara quizet och välj det i rummet. Alla kan spela utan konto. Dina frågor visas som du skrev dem,
          även när en spelare har valt ett annat språk.</p>
      </details>
      <details>
        <summary>Hur spelar vi med kartfrågor?</summary>
        <p>Slå på <strong>Kartfrågor</strong> i lobbyn när alla kan rösta. I en runda med tio frågor får ni fyra kartor. Stäng av reglaget för att spela utan kartor.
          Om valet är spärrat behöver någon uppdatera appen eller gå med via webben.</p>
        <p>Zooma in, tryck där du tror att platsen ligger och lås svaret inom 30 sekunder. Tryck igen för att flytta
          nålen innan du låser. Du får en poäng inom 75 km på Sverigekartan eller 250 km på världskartan.
          När tiden är ute eller alla har svarat ser ni allas nålar och avstånd.</p>
      </details>
      <details>
        <summary>Tv:n syns inte i listan</summary>
        <p>Anslut mobilen och tv:n till samma wifi. Välj Google Cast i appen eller
          öppna Kontrollcenter på iPhone och välj <strong>Skärmdubblering</strong> för AirPlay.
          Du kan också öppna <a href="/tv">tv-vyn</a> i en webbläsare på en större skärm.</p>
      </details>
      <details>
        <summary>Jag tappade anslutningen</summary>
        <p>Öppna <strong>Soffquiz</strong> igen på samma mobil om du spelade i appen.
          Spelade du på webben öppnar du rumslänken i samma webbläsare. Om du lämnade rummet
          kan du gå med igen när värden är i lobbyn.</p>
      </details>
    </>,
  },
  {
    id: "anmal", label: "Anmälningar", title: "Anmäl en spelare eller en fråga",
    body: <>
      <p>Öppna <strong>Vänner</strong> och tryck på de tre prickarna vid spelaren eller meddelandet.
        Välj <strong>Anmäl</strong> innan du blockerar någon, eftersom blockeringen raderar er chatt.
        Läs mer om <a href="/regler#anmal">anmälningar och blockering</a>.</p>
      <p>Är det fel i en quizfråga? Välj <strong>Rapportera frågan</strong> vid svaret i appen.
        Beskriv felet och utelämna personuppgifter.</p>
    </>,
  },
  {
    id: "radera", label: "Radera konto", title: "Radera ditt konto",
    body: <>
      <p>Välj <strong>Profil</strong>, öppna <strong>Kontoinställningar</strong> och välj <strong>Radera konto</strong>.
        Du kan också <a href="/account/delete">radera kontot på webben</a> med samma inloggning.
        För att radera en gästprofil använder du <strong>Konto och inloggning</strong> på den ursprungliga mobilen.</p>
      <p>Raderingen är permanent. I <a href="/sv/integritet#radering">integritetspolicyn</a> kan du se vad som tas bort.</p>
    </>,
  },
  {
    id: "kontakt", label: "Kontakt", title: "Kontakta oss",
    body: <>
      <p>Mejla oss på {contact}. Eagerpatch AB hjälper dig med spelet och svarar på frågor om ditt konto
        och dina personuppgifter.</p>
      <p>Beskriv gärna vad som hände och om du spelade på iPhone, Android eller i en webbläsare.
        Skicka aldrig lösenord, inloggningskoder eller privata chattmeddelanden.</p>
    </>,
  },
];

const privacy: Section[] = [
  {
    id: "profil", label: "Profil och konto", title: "Det här sparar vi om dig",
    body: <>
      <p><strong>Eagerpatch AB</strong> är personuppgiftsansvarig för Who’s Wiser? i apparna och på
        whoswiser.com. Har du frågor om dina uppgifter kan du skriva till {contact}.</p>
      <p><strong>I appen</strong> får du ett spelar-ID och väljer ett spelarnamn. Vi sparar när du skapade
        profilen, vilka frågor du har sett, dina svar, svarstider, resultat och pågående matcher.
        Vi sparar även ditt språkval för att kunna matcha frågor mellan spelare.
        Det gör att du kan fortsätta spela, få nya frågor, se dina framsteg och jämföra dina resultat med andras.</p>
      <p><strong>Som gäst i appen</strong> kan du spela Mot alla, skapa ett soffquiz eller gå med i ett rum. Om du senare kopplar
        gästprofilen till ett nytt konto följer spelhistoriken med.</p>
      <p><strong>Med Apple eller Google</strong> kan du spela dueller och använda Vänner. Vi ber om en
        identifierare för att känna igen dig och sparar den i omvandlad form tillsammans med ditt val
        av inloggning. Vi begär varken ditt namn, din e-postadress eller dina kontakter från leverantören.
        Ditt lösenord stannar hos Apple eller Google. Spelet läser inte telefonens adressbok.</p>
      <p>Din inloggning gäller i högst 90 dagar per enhet. Du kan logga ut tidigare.
        För Apple sparar vi också en krypterad nyckel så att vi kan återkalla kopplingen när du raderar kontot.</p>
    </>,
  },
  {
    id: "spel", label: "Synligt i spelet", title: "Vad kan andra se?",
    body: <>
      <p><strong>Duell.</strong> Den som har en vanlig duellkod kan se vem som bjuder in.
        Motspelaren ser ditt spelarnamn och hur det går i matchen. En utmaning via Vänner är knuten till just den vänskapen.</p>
      <p><strong>Soffquiz.</strong> Du kan delta i appen eller på webben utan konto. Vi sparar namnet du väljer i rummet,
        din röst, dina svar, svarstider och poäng. Den som har rumskoden kan se namn, sammanräknade
        röster och resultat. När frågan stängs ser alla vem som valde vilket svar. Vid avslutningen kan
        den snabbaste spelarens namn och svarstid visas. Välj gärna ett smeknamn.</p>
      <p>För att undvika upprepningar sparar vi vilka frågor och kartplatser som visats i värdens spelprofil,
        även efter att rummet stängts. Historiken raderas med profilen. Egna quiz ingår inte i historiken.</p>
      <p><strong>Egna quiz.</strong> Dina quiz sparas på ditt konto tills du tar bort dem eller kontot.
        När du väljer ett quiz får rummet en kopia. Den som har koden kan se titeln och under spelets gång
        frågorna, svaren och förklaringarna. Undvik privata uppgifter. Om du ändrar eller tar bort ett sparat quiz
        finns en redan vald kopia kvar tills värden byter quiz, återgår till lobbyn efter spel eller rummet löper ut.</p>
      <p>Rummet löper ut efter fyra timmar. När värden väljer <strong>Spela igen</strong> börjar en ny
        fyratimmarsperiod. Därefter tar vi bort rumsuppgifterna.</p>
    </>,
  },
  {
    id: "vanner", label: "Vänner och chatt", title: "Vänner, chatt och anmälningar",
    body: <>
      <p>Vi sparar din vänkod, vänförfrågningar, vänlista, blockeringar och när du godkände
        {" "}<a href="/regler">reglerna</a>. Den som får en förfrågan ser ditt spelarnamn.
        Du och en vän kan skriva till varandra när ni båda godkänt vänskapen.</p>
      <p>Vi sparar de senaste <strong>200 meddelandena per chatt i högst 90 dagar</strong> och håller
        reda på vilka du läst. Vi kan läsa meddelandena på servern och filtrerar text automatiskt för att
        stoppa bland annat kränkningar. Tar någon av er bort vänskapen eller blockerar den andra
        raderas chatten för er båda.</p>
      <p>Om du <a href="/regler#anmal">anmäler en spelare eller ett meddelande</a> kan en moderator granska
        spelarnamnen, anledningen och det anmälda meddelandet. Vi sparar anmälan separat i högst
        90 dagar från anmälningstillfället, även om chatten raderas.</p>
      <p>Rapporterar du ett fel i en quizfråga sparar vi orsaken och din eventuella kommentar
        för att kunna rätta frågan. Ta inte med privata uppgifter i kommentaren.</p>
    </>,
  },
  {
    id: "teknik", label: "Teknik och lagring", title: "Så fungerar tjänsten",
    body: <>
      <p>Vi använder Cloudflare för att leverera webbplatsen, driva spelet och lagra speldata.
        När du ansluter behandlas tekniska uppgifter som din IP-adress för att trafiken ska nå rätt enhet.
        Spelet använder krypterade anslutningar till servern.</p>
      <p>Kartfrågor hämtar kartdata från <a href="https://openfreemap.org/">OpenFreeMap</a>.
        Tjänsten tar emot din IP-adress och vilka kartområden du visar. Vi skickar inga namn eller svar till tjänsten.
        Kartnålen är en gissning och spelet använder inte enhetens position.</p>
      <p>Apple eller Google hanterar den inloggning du väljer. Om du visar spelet på tv med Google Cast
        eller AirPlay används även den tjänsten. Vi använder inga annonsverktyg i spelet.</p>
      <p>Google Cast i iOS-appen kan samla in enhets-ID, diagnostik och uppgifter om hur du använder
        funktionen. Google använder dem för att få tjänsten att fungera och för analys.
        Enligt Googles uppgifter kopplas dessa uppgifter inte till din identitet och används inte för spårning.</p>
      <p>På Android skickar Google Cast anonyma uppgifter om hur Cast-funktionerna används till Google.
        Google sammanställer uppgifterna för att förbättra tjänsten och raderar sedan de enskilda loggarna.</p>
      <p>Appen sparar en nyckel för din profil på enheten. När du går med i ett soffquiz sparar appen eller
        webbläsaren en slumpmässig biljett för rummet så att du kan återansluta. Biljetten och ditt val av frågespråk
        kan ligga kvar lokalt efter att rummet har gått ut. I webbläsaren kan du ta bort dem genom att rensa webbplatsens data.
        Om du väljer språk för webbplatsen sparas det i fliken.</p>
      <p>Vid inloggning använder vi en tillfällig säkerhetskaka i högst tio minuter.
        Vid kontoradering på webben sparas också en tillfällig kontrollkod i fliken.</p>
    </>,
  },
  {
    id: "radering", label: "Radering", title: "Så tar du bort dina uppgifter",
    body: <>
      <p>Din profil och spelhistorik finns kvar tills du raderar dem. Gå till <strong>Profil</strong> i
        appen eller <a href="/account/delete">radera ditt konto på webben</a>.
        En gästprofil i appen raderas på enheten där den skapades.</p>
      <p>Vi avslutar alla inloggningar och tar bort profil, spelhistorik, vänner, chattar,
        anmälningar och frågekommentarer som är kopplade till kontot. Det kan ta en stund
        att rensa gemensamma matcher och rum. Sammanräknad frågestatistik utan koppling
        till din profil finns kvar.</p>
      <p>Vi behåller ditt tidigare spelar-ID för att förhindra att en gammal inloggningsnyckel
        återaktiverar profilen.</p>
    </>,
  },
  {
    id: "kontakt", label: "Dina rättigheter", title: "Dina rättigheter och kontakt",
    body: <>
      <p>Kontakta Eagerpatch AB på {contact} om du vill få en kopia av dina uppgifter, rätta ett fel,
        begära radering eller begränsning, invända mot hur vi använder uppgifterna eller flytta dem
        till en annan tjänst. Vi kan behöva kontrollera att kontot är ditt.</p>
      <p>Om du mejlar oss använder vi din e-postadress och innehållet i ditt meddelande för att
        hantera ärendet. Skicka aldrig lösenord eller inloggningskoder.</p>
      <p>Du kan också lämna klagomål till <a href="https://www.imy.se/">Integritetsskyddsmyndigheten</a>.</p>
    </>,
  },
];

type GuideProps = { guide: Guide; logo: string; owl: string };

export function GuidePage({ guide, logo, owl }: GuideProps) {
  const help = guide === "support";
  const { language, t } = useLocale();
  const sections = language === "en" ? englishGuides(guide, contact) : help ? support : privacy;
  const info = guideInfo(language, guide);
  const wordmark = <img className="wordmark" src={logo} width={1010} height={177} alt={APP_NAME} />;
  useEffect(() => {
    const target = location.hash.slice(1);
    if (target) document.getElementById(target)?.scrollIntoView();
  }, []);
  return <main className={"front guide-page " + guide} id="start">
    <div className="showtime">
      <header className="bound">
        <a href="/">{wordmark}</a>
        <a className="show-tv" href={guideLink(language, help ? "integritet" : "support")}>{help ? t("Integritet", "Privacy") : "Support"} {arrowOutIcon}</a>
      </header>
      <div className="bound guide-cover">
        <div>
          <h1>{info.title}</h1>
          <p>{info.description}</p>
          {help && <a className="guide-contact" href={"mailto:" + address}>{address} {arrowOutIcon}</a>}
        </div>
        <div className="guide-owl"><img src={owl} alt="" width="256" height="256"/></div>
      </div>
    </div>
    <div className="bound guide-body">
      <nav aria-label={t("På den här sidan", "On this page")}>
        {sections.map(item => <a key={item.id} href={"#" + item.id}>{item.label}</a>)}
      </nav>
      <article>
        {sections.map(item => <section key={item.id} id={item.id}>
          <h2>{item.title}</h2>
          {item.body}
        </section>)}
      </article>
    </div>
    <SiteFooter logo={wordmark} guide={guide}/>
  </main>;
}
