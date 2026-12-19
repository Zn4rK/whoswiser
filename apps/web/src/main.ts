import { APP_NAME, type InviteInfo, type User } from "@klokduell/shared";
import { startRouter, type App, type Screen } from "./app";
import { createBackend } from "./backend";
import { duelScreen } from "./screens/duel";
import { homeScreen } from "./screens/home";
import { joinScreen } from "./screens/join";
import { onboardingScreen } from "./screens/onboarding";
import { poolPickerScreen, poolPlayScreen, poolResultScreen } from "./screens/pool";
import { profileScreen } from "./screens/profile";
import { duelPlayScreen, pickScreen, summaryScreen } from "./screens/rounds";
import { installFonts } from "./ui/fonts";
import "./styles/base.css";
import "./styles/play.css";
import "./styles/screens.css";

async function boot(): Promise<void> {
  const fonts = installFonts();
  document.title = APP_NAME;
  const root = document.getElementById("app")!;
  if (!__DEMO__ && ["/play", "/tv", "/host"].includes(location.pathname)) {
    const { startRoom } = await import("./room");
    startRoom(root);
    return;
  }
  const backend = await createBackend();
  let user: User | null = await backend.currentUser();
  await fonts;

  // A newcomer who arrives by invite link sees who is challenging them.
  const invitedBy = /^#\/j\/([^?]+)/.exec(location.hash)?.[1];
  let invite: InviteInfo | null = null;
  if (!user && invitedBy) invite = await backend.peekInvite(invitedBy).catch(() => null);

  const app: App = startRouter(
    {
      backend,
      root,
      get user() {
        return user!;
      },
    },
    [
      [/^$/, homeScreen],
      [/^duel\/([^/]+)$/, duelScreen],
      [/^pick\/([^/]+)$/, pickScreen],
      [/^play\/([^/]+)$/, duelPlayScreen],
      [/^summary\/([^/]+)\/(\d+)$/, summaryScreen],
      [/^pool$/, poolPickerScreen],
      [/^pool\/play$/, poolPlayScreen],
      [/^pool\/result\/([^/]+)$/, poolResultScreen],
      [/^j\/([^/]+)$/, joinScreen],
      [/^profile$/, profileScreen],
    ],
    (): Screen | null =>
      user
        ? null
        : onboardingScreen({ backend, root, go: () => {} }, invite, async (created) => {
            user = created;
            // "Anta utmaningen" on the name screen is the acceptance: go straight into the duel.
            const joined = invite?.joinable ? await backend.joinDuel(invite.code).catch(() => null) : null;
            app.go(joined ? `duel/${joined.id}` : location.hash.replace(/^#\/?/, ""));
          }),
  );
}

void boot();
