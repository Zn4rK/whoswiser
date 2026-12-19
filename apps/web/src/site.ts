import { SITE_ORIGIN, categoryIdOf, findCategory } from "@whoswiser/shared";

export const defaultCastID = (origin: string) => origin === SITE_ORIGIN ? "DF92C4B2" : "";

export function publicPath(target: string) {
  const [route = "", query = ""] = target.split("?");
  const [page, id, round] = route.split("/");
  if (page === "j") return "/join/" + id;
  if (page === "pick" || page === "play") return "/duel/" + id + "/" + page;
  if (page === "summary") return "/duel/" + id + "/round/" + round;
  const params = new URLSearchParams(query);
  if (page === "duel" && params.has("invite")) return "/duel/" + id + "/invite";
  if (route === "pool/play" && params.get("category")) return "/pool/play/" + categoryIdOf(params.get("category")!);
  return "/" + target;
}

// Readable public paths for friends and QR codes. The local file demo uses no server.
export function gamePath(path: string) {
  const parts = path.replace(/^\/+|\/+$/g, "").split("/");
  const [page, id, action, round] = parts;
  if (page === "duel" && id && action) {
    if (action === "invite") return "duel/" + id + "?invite=1";
    if (action === "round" && round) return "summary/" + id + "/" + round;
    if (action === "pick" || action === "play") return action + "/" + id;
  }
  if (page === "pool" && id === "play" && action) {
    const category = findCategory(action);
    return category ? "pool/play?category=" + encodeURIComponent(category.sv) : "pool";
  }
  return parts.join("/");
}

export function roomPath(path: string) {
  const result = /^\/(host|play|tv|cast)(?:\/([^/]+))?\/?$/.exec(path);
  return result ? { mode: result[1] as "host" | "play" | "tv" | "cast", code: result[2] } : null;
}
