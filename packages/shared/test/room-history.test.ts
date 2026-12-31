import { it, expect } from "vitest";
import { advanceRoom, createRoom, createRng, distanceKm, joinRoom, mapPoint, mapLocation, roomAnswer, voteRoom } from "../src";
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
