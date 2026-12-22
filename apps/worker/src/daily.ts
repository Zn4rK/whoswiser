import { ALL_LANGUAGES, createRng, MIXED_CATEGORY, POOL_SET_SIZE, selectRound, type PoolSet } from "@whoswiser/shared";
import { sharedBank } from "./catalog";

// Use a single calendar across clients, including the weeks when Stockholm changes clocks.
const clock = new Intl.DateTimeFormat("en-US", {
  timeZone: "Europe/Stockholm", year: "numeric", month: "2-digit", day: "2-digit",
});

export function stockholmDate(now: number): string {
  const parts = Object.fromEntries(clock.formatToParts(now).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function canRevealDaily(id: string, started: boolean, now: number): boolean {
  if (id === "daily-" + stockholmDate(now)) return true;
  // Give an in-flight game half an hour to finish across midnight.
  return started && id === "daily-" + stockholmDate(now - 30 * 60_000);
}

/** Once per day, in the day's SetDO. This list is private and independent of regular sets. Everyone gets the same ten, so they must exist in every language. */
export function drawDaily(id: string, quarantined: string[]): PoolSet {
  const filter = { used: new Set<string>(), seen: new Set<string>(), blocked: new Set(quarantined) };
  const questionIds = selectRound(sharedBank(ALL_LANGUAGES), MIXED_CATEGORY, filter, createRng(id), POOL_SET_SIZE);
  return { id, number: 1, category: null, questionIds };
}
