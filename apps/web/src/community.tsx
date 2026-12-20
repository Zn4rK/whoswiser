import { useEffect } from "react";
import { mascot, wordmark } from "./ui/brand";
import { arrowUpIcon, svg } from "./ui/dom";
import { arrow, phoneIcon, ScreenWave } from "./ui/playroom";

const guidelines = [
  {
    icon: svg(<path d="M12 3a9 8 0 0 0-7.7 12.2L3 21l5.8-2.5A9 8 0 1 0 12 3ZM9 9h.01M15 9h.01M9 13q3 3 6 0"/>, 2),
    title: "Var en bra motspelare",
    text: "Gratulera gärna till en snygg gissning. Hot, trakasserier, hat och sexuellt innehåll är förbjudna. Det gäller även spelarnamn.",
  },
  {
    icon: svg(<path d="M12 2 3.5 5.5V11q0 7 8.5 11 8.5-4 8.5-11V5.5ZM8.5 12l2.4 2.4 4.8-5.2"/>, 2),
    title: "Håll privata uppgifter för dig själv",
    text: "Dela bara vänkoden med personer du vill spela med. Håll adresser, telefonnummer och andra privata uppgifter utanför chatten, både dina egna och andras.",
  },
  {
    icon: svg(<path d="M7.5 12V6a1.5 1.5 0 0 1 3 0v5-7.5a1.5 1.5 0 0 1 3 0V11 5a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v6a7.5 7.5 0 0 1-13.2 5l-3.5-5a1.7 1.7 0 0 1 2.5-2.2l2.2 2.1Z"/>, 1.8),
    title: "Respektera ett nej",
    text: "Låt den som tackat nej till en vänförfrågan eller duell vara i fred. Skicka inte reklam, spam eller upprepade inbjudningar.",
  },
];

export function CommunityRules() {
  useEffect(() => {
    const target = location.hash.slice(1);
    if (target) document.getElementById(target)?.scrollIntoView();
  }, []);

  return <main className="front community" id="start">
    <div className="showtime">
      <header className="bound">
        <a href="/">{wordmark()}</a>
        <a className="show-tv" href="#anmal">Få hjälp {arrow}</a>
      </header>
      <div className="bound rules-intro">
        <div>
          <h1>Regler för vänner och chatt</h1>
          <p>Logga in i appen och välj <strong>Vänner</strong>. Med en vänkod kan du skicka en förfrågan.
            När ni båda har sagt ja kan ni chatta och utmana varandra på duell.</p>
        </div>
        {mascot()}
      </div>
      <ScreenWave/>
    </div>
    <article className="bound">
      <h2>Så spelar vi ihop</h2>
      <ul>{guidelines.map(({ icon, title, text }) =>
        <li key={title}>
          <span>{icon}</span>
          <div><h3>{title}</h3><p>{text}</p></div>
        </li>)}
      </ul>
      <p className="rules-limit">Skriv högst 500 tecken per meddelande och använd högst fem rader.
        Ett automatiskt filter kan stoppa kränkande språk, länkar, e-postadresser och telefonnummer.</p>
      <section id="anmal">
        <h2>Anmäl eller blockera</h2>
        <p>Öppna <strong>Vänner</strong> i appen. Tryck på de tre prickarna vid en vänförfrågan,
          en spelare eller ett meddelande du har fått.</p>
        <p>Välj <strong>Anmäl</strong> och ange en anledning. En moderator kan granska anmälan och
          stänga av spelaren från att använda Vänner och chatten.</p>
        <p>Välj <strong>Blockera</strong> för att stoppa nya förfrågningar och meddelanden.
          Chatten försvinner för er båda. Om du vill anmäla ett meddelande behöver du göra det
          innan du blockerar spelaren.</p>
        <a className="open-app" href="whoswiser://home">{phoneIcon} Öppna appen {arrow}</a>
      </section>
      <section id="sparas">
        <h2>Vad sparas?</h2>
        <p><strong>Vänner.</strong> Vi sparar din vänkod, dina vänförfrågningar, din vänlista och dina
          blockeringar. Den du skickar en förfrågan till ser ditt spelarnamn.</p>
        <p><strong>Chattar.</strong> Vi sparar de senaste 200 meddelandena i varje chatt i högst
          90 dagar och håller reda på vilka du läst. Om någon av er tar bort vänskapen eller
          blockerar den andra raderas chatten för båda.</p>
        <p><strong>Anmälningar.</strong> Om du anmäler något kan vi spara anledningen, spelarnamnen
          och det anmälda meddelandet separat i upp till 90 dagar efter anmälan.
          Det gäller även om chatten raderas.</p>
        <p>När du <a href="/account/delete">raderar ditt konto</a> tar vi även bort din vänlista,
          dina chattar och uppgifter som kopplar anmälningar till dig.</p>
      </section>
    </article>
    <footer><div className="bound">
      <a href="/">{wordmark()}</a>
      <a href="/">Till startsidan</a>
      <a href="#start">Till toppen {arrowUpIcon}</a>
    </div></footer>
  </main>;
}
