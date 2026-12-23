import type { Language } from "@whoswiser/shared";

// Duel invitations are app links. Only the six-character room code opens a web game.
export function duelCode(input: string) {
  return /^[A-HJKMNP-Z2-9]{5}$/i.test(input) ? input.toUpperCase() : undefined;
}

export function duelInvite(path: string) {
  return duelCode(/^\/join\/([^/]+)\/?$/i.exec(path)?.[1] ?? "");
}

export function roomPath(path: string) {
  if (/^\/cast\/?$/.test(path)) return { mode: "cast" as const };
  const result = /^\/(play|tv)(?:\/([^/]+))?\/?$/.exec(path);
  return result ? { mode: result[1] as "play" | "tv", code: result[2] } : null;
}

export function isRulesPage(path: string) {
  return /^\/regler\/?$/.test(path);
}

export const guides = {
  support: {
    title: "Hjälp och support",
    description: "Få hjälp med att logga in, utmana en vän, ansluta till ett soffquiz eller anmäla en spelare.",
  },
  integritet: {
    title: "Integritetspolicy",
    description: "Så använder vi uppgifter om dig i Who’s Wiser? Läs vad andra spelare ser, hur länge uppgifterna sparas och hur du raderar dem.",
  },
} as const;

export type Guide = keyof typeof guides;

const english = {
  support: {
    title: "Help and support",
    description: "Get help signing in, challenging a friend, joining a Couch Quiz or reporting a player.",
  },
  integritet: {
    title: "Privacy policy",
    description: "How Who’s Wiser? uses your data, what other players can see, how long we keep your data and how to delete it.",
  },
} as const;

export const guideInfo = (language: Language, guide: Guide) => (language === "en" ? english : guides)[guide];
export const guideLink = (language: Language, guide: Guide) =>
  language === "en" ? (guide === "support" ? "/en/support" : "/en/privacy") : "/sv/" + guide;

export function guidePath(path: string): Guide | undefined {
  const slug = path.replace(/\/$/, "");
  if (slug === "/support" || slug === "/en/support" || slug === "/sv/support") return "support";
  if (slug === "/integritet" || slug === "/en/privacy" || slug === "/sv/integritet") return "integritet";
}
