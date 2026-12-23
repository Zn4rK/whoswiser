import type { ReactNode } from "react";
import { pageLanguage } from "./language";
import { LanguageContext, locales, localizeDocument } from "./locale";
import { createRoot } from "react-dom/client";
import { APP_NAME, SITE_ORIGIN } from "@whoswiser/shared";
import { duelInvite, guidePath, guideInfo, isRulesPage, roomPath } from "./site";
import "@fontsource-variable/familjen-grotesk/wght.css";
import { Landing } from "./landing";
import logo from "../../../brand/wordmark.svg";
import owl from "../../../brand/owl.webp";
import "../styled-system/styles.css";

async function boot() {
  if (location.hostname === "www.whoswiser.com") {
    location.replace(SITE_ORIGIN + location.pathname + location.search + location.hash);
    return;
  }
  const path = location.pathname;
  const language = pageLanguage();
  localizeDocument(language);
  const { t } = locales[language];
  const deleting = /^\/account\/delete\/?$/.test(path);
  const rules = isRulesPage(path);
  const fragment = deleting ? location.hash.slice(1) : "";
  if (deleting && (location.hash || location.search)) history.replaceState(null, "", "/account/delete");
  if (rules && (path !== "/regler" || location.search)) history.replaceState(null, "", "/regler" + location.hash);
  const root = document.getElementById("app")!;
  const renderer = createRoot(root);
  const render = (page: ReactNode) => renderer.render(<LanguageContext value={language}>{page}</LanguageContext>);
  // The production build also serves these pages as standalone HTML.
  const guide = guidePath(path);
  if (guide) {
    const { GuidePage } = await import("./guide");
    document.title = guideInfo(language, guide).title + " · " + APP_NAME;
    render(<GuidePage guide={guide} logo={logo} owl={owl}/>);
    return;
  }
  if (deleting || rules) {
    document.title = (rules ? t("Regler för vänner och chatt", "Friends and chat rules") : t("Radera konto", "Delete account")) + " · " + APP_NAME;
    const description = rules
      ? t("Läs reglerna för vänner och chatt, hur du anmäler eller blockerar en spelare och hur länge dina meddelanden sparas.", "Read the rules for friends and chat, how to report or block a player and how long we keep messages.")
      : t("Så raderar du ditt konto, din spelhistorik och dina chattar.", "How to delete your account, game history and chats.");
    document.querySelector('meta[property="og:title"]')?.setAttribute("content", document.title);
    for (const meta of document.querySelectorAll('meta[name="description"], meta[property="og:description"]')) {
      meta.setAttribute("content", description);
    }
    try {
      if (rules) {
        const { CommunityRules } = await import("./community");
        render(<CommunityRules />);
      } else {
        const { accountDeletion } = await import("./account-delete");
        render(accountDeletion(fragment, t));
      }
    } catch {
      render(<main className="deletion"><section>
        <h1>{t("Det gick inte att läsa in sidan", "Couldn’t load the page")}</h1>
        <a href={rules ? "/regler" : "/account/delete"}>{t("Försök igen", "Try again")}</a>
      </section></main>);
    }
    return;
  }
  const room = roomPath(path);
  if (room) {
    try {
      const { Room } = await import("./room");
      render(<Room root={root} {...room} />);
    } catch {
      render(<Landing offline />);
    }
    return;
  }
  const invite = duelInvite(path);
  const invalid = !invite && (path === "/join" || path.startsWith("/join/"));
  if (!invite && !invalid && (path !== "/" || location.hash.startsWith("#/") || location.search.includes("backend="))) history.replaceState(null, "", "/");
  document.title = (invite || invalid ? t("Duellinbjudan", "Duel invitation") : t("Soffquiz", "Couch Quiz")) + " · " + APP_NAME;
  if (invite) {
    const description = t("Ladda ner appen och logga in för att tacka ja till duellen. Ni behöver varsitt konto.",
      "Download the app and sign in to accept the duel. Each player needs their own account.");
    document.querySelector('meta[property="og:title"]')?.setAttribute("content", document.title);
    for (const meta of document.querySelectorAll('meta[name="description"], meta[property="og:description"]')) {
      meta.setAttribute("content", description);
    }
  }
  render(<Landing invite={invite} invalid={invalid} formerHost={/^\/host(?:\/|$)/.test(path)} />);
}

void boot();
