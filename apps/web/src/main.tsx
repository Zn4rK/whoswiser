import { createRoot } from "react-dom/client";
import { APP_NAME, SITE_ORIGIN, type InviteInfo, type User } from "@whoswiser/shared";
import { currentPath, startRouter, type App, type Screen } from "./app";
import { roomPath } from "./site";
import { createBackend } from "./backend";
import { duelScreen } from "./screens/duel";
import { homeScreen } from "./screens/home";
import { joinScreen } from "./screens/join";
import { onboardingScreen } from "./screens/onboarding";
import { poolPickerScreen, poolPlayScreen, poolResultScreen } from "./screens/pool";
import { profileScreen } from "./screens/profile";
import { duelPlayScreen, pickScreen, summaryScreen } from "./screens/rounds";
import { installFonts } from "./ui/fonts";
import "../styled-system/styles.css";

const root = document.getElementById("app")!;
const renderer = createRoot(root);

async function boot() {
  if (location.hostname === "www.whoswiser.com") {
    location.replace(SITE_ORIGIN + location.pathname + location.search + location.hash);
    return;
  }
  const fonts = installFonts();
  document.title = APP_NAME;
  const room = !__DEMO__ && roomPath(location.pathname);
  if (room) {
    const { Room } = await import("./room");
    renderer.render(<Room root={root} {...room} />);
    return;
  }

  const backend = await createBackend();
  let user: User | null = await backend.currentUser();
  const invitedBy = /^join\/([a-z0-9]{5})$/i.exec(currentPath())?.[1];
  let invite: InviteInfo | null = null;
  if (!user && invitedBy) invite = await backend.peekInvite(invitedBy.toUpperCase()).catch(() => null);
  await fonts;
  startRouter(renderer, { backend, root, get user() { return user!; } }, [
    [/^$/, homeScreen],
    [/^duel\/([^/]+)$/, duelScreen],
    [/^pick\/([^/]+)$/, pickScreen],
    [/^play\/([^/]+)$/, duelPlayScreen],
    [/^summary\/([^/]+)\/(\d+)$/, summaryScreen],
    [/^pool$/, poolPickerScreen],
    [/^pool\/play$/, poolPlayScreen],
    [/^pool\/result\/([^/]+)$/, poolResultScreen],
    [/^join\/([^/]+)$/, joinScreen],
    [/^profile$/, profileScreen],
  ], (app: App): Screen | null => user ? null : onboardingScreen(app, invite, async created => {
    user = created;
    const joined = invite?.joinable ? await backend.joinDuel(invite.code).catch(() => null) : null;
    app.go(joined ? "duel/" + joined.id : currentPath(), { kind: "none" });
  }));
}

void boot().catch(() => renderer.render(<section className="screen">
  <h1>Vi tappade kontakten</h1>
  <button className="btn" onClick={() => location.reload()}>Försök igen</button>
</section>));
