import { expect, it } from "vitest";
import { duelCode, duelInvite, roomPath } from "../src/site";

it("keeps the web game limited to rooms and the Cast receiver", () => {
  for (const mode of ["play", "tv"]) {
    expect(roomPath("/" + mode)).toEqual({ mode, code: undefined });
    expect(roomPath("/" + mode + "/ABCD45/")).toEqual({ mode, code: "ABCD45" });
  }
  expect(roomPath("/cast")).toEqual({ mode: "cast" });
  for (const path of ["/", "/cast/ABC456", "/play/ABC456/foo", "/join/ABC45", "/duel/123/play", "/pool", "/profile"]) {
    expect(roomPath(path)).toBeNull();
  }
});

it("only forwards valid app invitation codes", () => {
  expect(duelCode("abc45")).toBe("ABC45");
  for (const raw of ["ABC456", "ABC4", "ABC4L", "ABC4O", "A0C45", "ABC45/", "ABC45?"]) {
    expect(duelCode(raw)).toBeUndefined();
  }
  expect(duelInvite("/join/abc45/")).toBe("ABC45");
  for (const path of ["/join/ABC456", "/join/abc", "/join/AB015", "/join/ABC45/foo", "/join/%20", "/play/ABC456"]) {
    expect(duelInvite(path)).toBeUndefined();
  }
});

it("keeps room creation and control in the native apps", () => {
  for (const path of ["/host", "/host/", "/host/ABC456", "/host/ABC456/"]) {
    expect(roomPath(path)).toBeNull();
    expect(duelInvite(path)).toBeUndefined();
  }
});
