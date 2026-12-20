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
