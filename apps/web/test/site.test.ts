import { expect, it } from "vitest";
import { defaultCastID, duelInvite, roomPath } from "../src/site";

it("keeps the web game limited to rooms and the Cast receiver", () => {
  for (const mode of ["play", "host", "tv"]) {
    expect(roomPath("/" + mode)).toEqual({ mode, code: undefined });
    expect(roomPath("/" + mode + "/ABCD45/")).toEqual({ mode, code: "ABCD45" });
  }
  expect(roomPath("/cast")).toEqual({ mode: "cast" });
  for (const path of ["/", "/cast/ABC456", "/play/ABC456/foo", "/join/ABC45", "/duel/123/play", "/pool", "/profile"]) {
    expect(roomPath(path)).toBeNull();
  }
});

it("only forwards valid app invitation codes", () => {
  expect(duelInvite("/join/abc45/")).toBe("ABC45");
  for (const path of ["/join/ABC456", "/join/abc", "/join/AB015", "/join/ABC45/foo", "/join/%20", "/play/ABC456"]) {
    expect(duelInvite(path)).toBeUndefined();
  }
});

it("only enables the real receiver on the production origin", () => {
  expect(defaultCastID("https://whoswiser.com")).toBe("DF92C4B2");
  expect(defaultCastID("https://whoswiser.com.example.org")).toBe("");
  expect(defaultCastID("http://localhost:8787")).toBe("");
});
