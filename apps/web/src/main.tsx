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
  installFonts();
  const root = document.getElementById("app")!;
  root.style.setProperty("--sky", `url("${sky}")`);
  const renderer = createRoot(root);
  const path = location.pathname;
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
