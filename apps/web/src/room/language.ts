import type { Language, RoomView } from "@whoswiser/shared";

export type Preference = Language | "";

/** Empty explicitly follows the TV. No preference yet defaults to the phone's language. */
export function guestPreference(stored: string | null, language: Language): Preference {
  return stored === "" || stored === "en" || stored === "sv" ? stored : language;
}

/** A reconnected ticket can predate a language choice in another room. The seat always wins. */
export function roomLocale(guest: boolean, room: RoomView | undefined, choice: Preference, fallback: Language): Language {
  if (!room) return guest ? choice || fallback : fallback;
  if (!guest) return room.language ?? "sv";
  if (room.you) return room.language ?? (choice || "sv");
  return choice || room.language || fallback;
}
