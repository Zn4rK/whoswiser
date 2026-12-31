import { it, expect } from "vitest";
import { advanceRoom, createRoom, createRng, distanceKm, joinRoom, mapPoint, mapLocation, roomAnswer, setRoomMaps, voteRoom } from "../src";
import { makeBank } from "./helpers";

it.each([{ categories: [] }, { categories: ["Cat 0"] }])("does not repeat the first 300 questions across rooms even with the same seed (%j)", ({ categories }) => {
  const bank = makeBank(2, 310);
  const history: string[] = [];
  for (let i = 0; i < 30; i++) {
    const rng = createRng(17);
    const room = createRoom("ABC234", "host", bank, new Set(), rng, 0);
    joinRoom(room, "host", "Liv");
    voteRoom(room, "host", { categories, count: 10 });
    advanceRoom(room, "host", -1, 0, { bank, rng, history });
    for (let j = 0; j < 10; j++) {
      if (categories.length) expect(room.questions[j]!.category).toBe(categories[0]);
      roomAnswer(room, "host", j, 1, room.startsAt + 1);
      advanceRoom(room, "host", j, room.startsAt + 2);
    }
    history.push(...room.seen!);
  }
  expect(new Set(history).size).toBe(300);
});

it("round-trips the global projection and scores across the date line", () => {
  for (const [lat, lon] of [[59.3,18.1],[-64.77,-64.05],[0,0]] as const) {
    const [a, b] = mapLocation(mapPoint(lat, lon));
    expect(a).toBeCloseTo(lat, 6);
    expect(b).toBeCloseTo(lon, 6);
  }
  expect(distanceKm(mapPoint(0,179.5), mapPoint(0,-179.5))).toBeCloseTo(111.195, 2);
});

it.each([
  { total: 1, expected: 1 }, { total: 2, expected: 1 }, { total: 3, expected: 1 },
  { total: 4, expected: 1 }, { total: 5, expected: 1 }, { total: 7, expected: 1 },
  { total: 8, expected: 2 }, { total: 10, expected: 2 }, { total: 15, expected: 3 },
  { total: 20, expected: 4 }, { total: 50, expected: 10 }, { total: 200, expected: 40 },
  { total: 350, expected: 63 }, // Only 63 distinct landmarks available in this fixture.
])("only mixes maps when the host turns them on ($expected of $total)", ({ total, expected }) => {
  const bank = makeBank(4, 100);
  for (const enabled of [undefined, true, false]) {
    const rng = createRng(7);
    const room = createRoom("ABC234", "host", bank, new Set(), rng, 0);
    joinRoom(room, "host", "Liv");
    voteRoom(room, "host", { categories: ["Cat 0", "Cat 1"], count: total });
    if (enabled !== undefined) {
      setRoomMaps(room, "host", true);
      setRoomMaps(room, "host", enabled);
    }
    const maps = (count: number) => {
      expect(enabled).toBe(true);
      return Array.from({ length: Math.min(count, 63) }, (_, i) => ({
        category: "Geografi", topic: "Världskartan", question: "Var?", options: [], answer: -1,
        map: { region: "world" as const, key: String(i), x: .5, y: .5, sv: "Här", en: "Here" },
      }));
    };
    advanceRoom(room, "host", -1, 0, { bank, rng, maps });
    expect(room.questions.length).toBe(total);
    const slots = room.questions.flatMap((q,i) => q.map ? [i+1] : []);
    expect(slots.length).toBe(enabled ? expected : 0);
    if (enabled && total === 10) expect(slots).toEqual([3, 8]);
    if (enabled && total === 20) expect(slots).toEqual([3, 8, 13, 18]);
    if (total >= 5) expect(room.questions.map(q => q.category)).toEqual(expect.arrayContaining(["Cat 0", "Cat 1"]));
  }
});
