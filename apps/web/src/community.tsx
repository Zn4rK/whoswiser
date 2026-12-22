import { useLocale, type Localize } from "./locale";
import { useEffect } from "react";
import { wordmark } from "./ui/brand";
import { svg } from "./ui/dom";
import { SiteFooter } from "./ui/site-footer";
import { arrow, phoneIcon, Playroom } from "./ui/playroom";

const guidelines = (t: Localize) => [
  {
    icon: svg(<path d="M12 3a9 8 0 0 0-7.7 12.2L3 21l5.8-2.5A9 8 0 1 0 12 3ZM9 9h.01M15 9h.01M9 13q3 3 6 0"/>, 2),
    title: t("Var en bra motspelare", "Be a good sport"),
    text: t("Gratulera gärna till en snygg gissning. Hot, trakasserier, hat och sexuellt innehåll är förbjudna. Det gäller även spelarnamn.", "Give credit for a good guess. Threats, harassment, hate and sexual content are forbidden, including in player names."),
  },
  {
    icon: svg(<path d="M12 2 3.5 5.5V11q0 7 8.5 11 8.5-4 8.5-11V5.5ZM8.5 12l2.4 2.4 4.8-5.2"/>, 2),
    title: t("Håll privata uppgifter för dig själv", "Keep private details private"),
    text: t("Dela bara vänkoden med personer du vill spela med. Håll adresser, telefonnummer och andra privata uppgifter utanför chatten, både dina egna och andras.", "Only share your friend code with people you want to play with. Keep addresses, phone numbers and other private details out of chat, including other people’s details."),
  },
  {
    icon: svg(<path d="M7.5 12V6a1.5 1.5 0 0 1 3 0v5-7.5a1.5 1.5 0 0 1 3 0V11 5a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v6a7.5 7.5 0 0 1-13.2 5l-3.5-5a1.7 1.7 0 0 1 2.5-2.2l2.2 2.1Z"/>, 1.8),
    title: t("Respektera ett nej", "Respect other players’ choices"),
    text: t("Låt den som tackat nej till en vänförfrågan eller duell vara i fred. Skicka inte reklam, spam eller upprepade inbjudningar.", "If someone declines a friend request or duel, leave them alone. Never send ads, spam or repeated invitations."),
  },
];

export function CommunityRules() {
  const { t } = useLocale();
  useEffect(() => {
    const target = location.hash.slice(1);
    if (target) document.getElementById(target)?.scrollIntoView();
  }, []);

  return <main className="front community" id="start">
    <div className="showtime">
      <header className="bound">
        <a href="/">{wordmark()}</a>
        <a className="show-tv" href="#anmal">{t("Få hjälp", "Get help")} {arrow}</a>
      </header>
      <div className="bound rules-intro">
        <div>
          <h1>{t("Regler för vänner och chatt", "Friends and chat rules")}</h1>
          <p>{t(
          <>Logga in i appen och välj <strong>Vänner</strong>. Med en vänkod kan du skicka en förfrågan.
            När ni båda har sagt ja kan ni chatta och utmana varandra på duell.</>,
          <>Sign in to the app and choose <strong>Friends</strong>. Send a friend request using a friend code. Once you both accept, you can chat and challenge each other to a duel.</>,
        )}</p>
        </div>
        <Playroom/>
      </div>
    </div>
    <article className="bound">
      <h2>{t("Så spelar vi ihop", "How we play together")}</h2>
      <ul>{guidelines(t).map(({ icon, title, text }) =>
        <li key={title}>
          <span>{icon}</span>
          <div><h3>{title}</h3><p>{text}</p></div>
        </li>)}
      </ul>
      <p className="rules-limit">{t(
          <>Skriv högst 500 tecken per meddelande och använd högst fem rader.
        Ett automatiskt filter kan stoppa kränkande språk, länkar, e-postadresser och telefonnummer.</>,
          <>Keep messages to 500 characters and five lines or fewer. An automatic filter may block offensive language, links, email addresses and phone numbers.</>,
        )}</p>
      <section id="anmal">
        <h2>{t("Anmäl eller blockera", "Report or block")}</h2>
        <p>{t(
          <>Öppna <strong>Vänner</strong> i appen. Tryck på de tre prickarna vid en vänförfrågan,
          en spelare eller ett meddelande du har fått.</>,
          <>Open <strong>Friends</strong> in the app. Tap the three dots next to a friend request, a player or a message you received.</>,
        )}</p>
        <p>{t(
          <>Välj <strong>Anmäl</strong> och ange en anledning. En moderator kan granska anmälan och
          stänga av spelaren från att använda Vänner och chatten.</>,
          <>Select <strong>Report</strong> and choose a reason. A moderator can review the report and suspend the player’s access to Friends and chat.</>,
        )}</p>
        <p>{t(
          <>Välj <strong>Blockera</strong> för att stoppa nya förfrågningar och meddelanden.
          Chatten försvinner för er båda. Om du vill anmäla ett meddelande behöver du göra det
          innan du blockerar spelaren.</>,
          <>Choose <strong>Block</strong> to stop new requests and messages. The chat disappears for both of you. If you want to report a message, do it before you block the player.</>,
        )}</p>
        <a className="open-app" href="whoswiser://home">{phoneIcon} {t("Öppna appen", "Open the app")} {arrow}</a>
      </section>
      <section id="sparas">
        <h2>{t("Vad sparas?", "What we keep")}</h2>
        <p>{t(
          <><strong>Vänner.</strong> Vi sparar din vänkod, dina vänförfrågningar, din vänlista och dina
          blockeringar. Den du skickar en förfrågan till ser ditt spelarnamn.</>,
          <><strong>Friends.</strong> We store your friend code, friend requests, friends list and blocks. Anyone you send a request to sees your player name.</>,
        )}</p>
        <p>{t(
          <><strong>Chattar.</strong> Vi sparar de senaste 200 meddelandena i varje chatt i högst
          90 dagar och håller reda på vilka du läst. Om någon av er tar bort vänskapen eller
          blockerar den andra raderas chatten för båda.</>,
          <><strong>Chats.</strong> We keep the latest 200 messages in each chat for up to 90 days and track which messages you’ve read. If either of you removes or blocks the other, we delete the chat for both of you.</>,
        )}</p>
        <p>{t(
          <><strong>Anmälningar.</strong> Om du anmäler något kan vi spara anledningen, spelarnamnen
          och det anmälda meddelandet separat i upp till 90 dagar efter anmälan.
          Det gäller även om chatten raderas.</>,
          <><strong>Reports.</strong> If you report something, we may store the reason, player names and reported message separately for up to 90 days after the report, even if the chat is deleted.</>,
        )}</p>
        <p>{t(
          <>När du <a href="/account/delete">raderar ditt konto</a> tar vi även bort din vänlista,
          dina chattar och uppgifter som kopplar anmälningar till dig.</>,
          <>When you <a href="/account/delete">delete your account</a>, we also delete your friends list, chats and information linking reports to you.</>,
        )}</p>
      </section>
    </article>
    <SiteFooter logo={wordmark()}/>
  </main>;
}
