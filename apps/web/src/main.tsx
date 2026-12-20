import { createRoot } from "react-dom/client";
import { APP_NAME, SITE_ORIGIN } from "@whoswiser/shared";
import { duelInvite, roomPath } from "./site";
import { installFonts } from "./ui/fonts";
import { Landing } from "./landing";
import sky from "../../../brand/sky.jpg";
import "../styled-system/styles.css";

async function boot() {
  if (location.hostname === "www.whoswiser.com") {
    location.replace(SITE_ORIGIN + location.pathname + location.search + location.hash);
    return;
  }
  const path = location.pathname;
  const deleting = /^\/account\/delete\/?$/.test(path);
  const fragment = deleting ? location.hash.slice(1) : "";
  if (deleting && (location.hash || location.search)) history.replaceState(null, "", "/account/delete");
  installFonts();
  const root = document.getElementById("app")!;
  root.style.setProperty("--sky", `url("${sky}")`);
  const renderer = createRoot(root);
  if (deleting) {
    document.title = "Radera konto · " + APP_NAME;
    try {
      const { accountDeletion } = await import("./account-delete");
      renderer.render(accountDeletion(fragment));
    } catch {
      renderer.render(<main className="deletion"><section>
        <h1>Det gick inte att läsa in sidan</h1>
        <a href="/account/delete">Försök igen</a>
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
