import { useEffect, useState } from "react";
import { useLocale } from "./locale";
import { guideLink } from "./site";
import { wordmark } from "./ui/brand";
import { checkIcon, svg } from "./ui/dom";
import { arrow, FeatureHeading } from "./ui/playroom";

function InstallGame() {
  const { t } = useLocale();
  // This is a hint, not a gate. The link may have been opened on another device.
  const [android, setAndroid] = useState(() => typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent));
  const testFlight = <a href="https://apps.apple.com/app/testflight/id899247664" rel="noreferrer">TestFlight</a>;
  const play = <a href="https://play.google.com/store/apps/details?id=com.eagerpatch.whoswiser" rel="noreferrer">Google Play</a>;
  return <>
    <h2>{t("Ladda ner Who’s Wiser?", "Download Who’s Wiser?")}</h2>
    <div className="invite-devices" role="group" aria-label={t("Din enhet", "Your device")}>
      <button aria-pressed={!android} onClick={() => setAndroid(false)}>iPhone / iPad</button>
      <button aria-pressed={android} onClick={() => setAndroid(true)}>Android</button>
    </div>
    <p aria-live="polite">
      {t("Betan kräver en separat testinbjudan. ", "You need a separate beta invitation. ")}
      {android ? t(
        <>Öppna testlänken med det inbjudna Google-kontot. Gå med i testet och installera spelet från {play}.</>,
        <>Open the test link with the invited Google account. Join the test and install the game from {play}.</>,
      ) : t(
        <>Hämta {testFlight} och öppna sedan testinbjudan på din enhet. Välj Installera.</>,
        <>Get {testFlight}, then open the beta invitation on your device and tap Install.</>,
      )}
    </p>
  </>;
}

function InviteCode({ code }: { code: string }) {
  const { t } = useLocale();
  const [feedback, setFeedback] = useState<"copied" | "manual">();
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(undefined), 3500);
    return () => clearTimeout(timer);
  }, [feedback]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setFeedback("copied");
    } catch {
      setFeedback("manual");
    }
  }
  return <button className="invite-code" onClick={copy} aria-label={t("Kopiera duellkod ", "Copy duel code ") + code}>
    <span role="status">{feedback === "copied" ? t("Kopierad!", "Copied!") :
      feedback === "manual" ? t("Skriv av koden", "Enter manually") : t("Duellkod", "Duel code")}</span>
    <b>{code}</b>
    {feedback === "copied" ? checkIcon : svg(<path d="M7 6V3h14v14h-3M3 7h13v14H3Z"/>)}
  </button>;
}

function ScanInvite({ code }: { code: string }) {
  const { language, t } = useLocale();
  const [qr, setQR] = useState("");
  useEffect(() => {
    if (!matchMedia("(min-width: 820px) and (pointer: fine)").matches) return;
    // Generate locally, using only the code and language. Never pass a private link to a QR service.
    const url = location.origin + "/join/" + code + (language === "sv" ? "?lang=sv" : "");
    void import("./room/qr").then(({ invitationQR }) => setQR(invitationQR(url))).catch(() => {
      // The visible code still works when the optional QR module is unavailable.
    });
  }, [code, language]);
  return qr && <div className="invite-qr">
    <img alt={t("QR-kod för duellen", "Duel invitation QR code")} src={qr} width={156} height={156}/>
    <span>{t("Skanna med mobilen för att öppna inbjudan.", "Scan with your phone to open the invitation.")}</span>
  </div>;
}

export function DuelInvite({ code }: { code: string }) {
  const { t, language } = useLocale();
  const other = language === "en" ? "sv" : "en";
  // The app URL opens the regular game. Never send an isolated review code there.
  const demo = typeof location !== "undefined" && location.hostname.endsWith("-review.eagerpatch.workers.dev");
  return <main className="front duel-invite">
    <div className="invite-wrap">
      <header>
        <a href="/">{wordmark()}</a>
        <a lang={other} href={"?lang=" + other}>{t("English", "Svenska")}</a>
      </header>
      <div className="invite-layout">
        <div className="invite-actions">
          <FeatureHeading mode="duel" title={t("Du har blivit utmanad!", "You’ve been challenged!")}/>
          <InviteCode code={code}/>
          {!demo && <>
            <a className="sun-button" href={"whoswiser://join/" + code}>{t("Öppna i appen", "Open in app")} {arrow}</a>
            <ScanInvite code={code}/>
          </>}
        </div>
        {demo ? <p>{t("Koden fungerar bara mellan demokonton. Logga in med det andra demokontot och välj Duellkod.",
          "This code only works between demo accounts. Sign in with the other demo account and choose Duel code.")}</p> :
        <ol className="invite-steps">
          <li><InstallGame/></li>
          <li>
            <h2>{t("Logga in i appen", "Sign in to the app")}</h2>
            <p>{t("Ni behöver varsitt konto för att spela. Välj Apple eller Google för att skapa ett konto eller logga in.",
              "Both players need their own account. Choose Apple or Google to create one or sign in.")}</p>
          </li>
          <li>
            <h2>{t("Gå med i duellen", "Join the duel")}</h2>
            <p>{t(<>Öppna länken igen eller välj <b>Duellkod</b> i appen och ange <b>{code}</b>.</>,
              <>Reopen the link or choose <b>Duel code</b> in the app and enter <b>{code}</b>.</>)}</p>
          </li>
        </ol>}
      </div>
      <a className="invite-help" href={guideLink(language, "support") + "#duell"}>{t("Hjälp med dueller", "Help with duels")}</a>
    </div>
  </main>;
}
