import { createRoot } from "react-dom/client";
import { APP_NAME, SITE_ORIGIN } from "@whoswiser/shared";
import { duelInvite, guidePath, guides, isRulesPage, roomPath } from "./site";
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
  const deleting = /^\/account\/delete\/?$/.test(path);
  const rules = isRulesPage(path);
  const fragment = deleting ? location.hash.slice(1) : "";
  if (deleting && (location.hash || location.search)) history.replaceState(null, "", "/account/delete");
  if (rules && (path !== "/regler" || location.search)) history.replaceState(null, "", "/regler" + location.hash);
  const root = document.getElementById("app")!;
  const renderer = createRoot(root);
  // The production build also serves these pages as standalone HTML.
  const guide = guidePath(path);
  if (guide) {
    const { GuidePage } = await import("./guide");
    document.title = guides[guide].title + " · " + APP_NAME;
    renderer.render(<GuidePage guide={guide} logo={logo} owl={owl}/>);
    return;
  }
  if (deleting || rules) {
    document.title = (rules ? "Regler för vänner och chatt" : "Radera konto") + " · " + APP_NAME;
    const description = rules
      ? "Läs reglerna för vänner och chatt, hur du anmäler eller blockerar en spelare och hur länge dina meddelanden sparas."
      : "Så raderar du ditt konto, din spelhistorik och dina chattar.";
    document.querySelector('meta[property="og:title"]')?.setAttribute("content", document.title);
    for (const meta of document.querySelectorAll('meta[name="description"], meta[property="og:description"]')) {
      meta.setAttribute("content", description);
    }
    try {
      if (rules) {
        const { CommunityRules } = await import("./community");
        renderer.render(<CommunityRules />);
      } else {
        const { accountDeletion } = await import("./account-delete");
        renderer.render(accountDeletion(fragment));
      }
    } catch {
      renderer.render(<main className="deletion"><section>
        <h1>Det gick inte att läsa in sidan</h1>
        <a href={rules ? "/regler" : "/account/delete"}>Försök igen</a>
      </section></main>);
    }
    return;
  }
  const room = roomPath(path);
  if (room) {
    try {
      const { Room } = await import("./room");
      renderer.render(<Room root={root} {...room} />);
    } catch {
      renderer.render(<Landing offline />);
    }
    return;
  }
  const invite = duelInvite(path);
  const invalid = !invite && (path === "/join" || path.startsWith("/join/"));
  if (!invite && !invalid && (path !== "/" || location.hash.startsWith("#/") || location.search.includes("backend="))) history.replaceState(null, "", "/");
  document.title = (invite || invalid ? "Duellinbjudan" : "Soffquiz") + " · " + APP_NAME;
  renderer.render(<Landing invite={invite} invalid={invalid} formerHost={/^\/host(?:\/|$)/.test(path)} />);
}

void boot();
