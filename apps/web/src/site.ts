// Duel invitations are app links. Only the six-character room code opens a web game.
export function duelInvite(path: string) {
  return /^\/join\/([A-HJKMNP-Z2-9]{5})\/?$/i.exec(path)?.[1]?.toUpperCase();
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

export function guidePath(path: string): Guide | undefined {
  const slug = path.replace(/\/$/, "");
  if (slug === "/support") return "support";
  if (slug === "/integritet") return "integritet";
}
