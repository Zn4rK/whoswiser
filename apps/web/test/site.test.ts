import { expect, it } from "vitest";
import { CATEGORIES } from "@whoswiser/shared";
import { defaultCastID, publicPath, gamePath, roomPath } from "../src/site";

it("keeps duel play and TV paths separate on direct navigation", () => {
  expect(publicPath("j/ABC45")).toBe("/join/ABC45");
  expect(roomPath("/play/ABCD45")).toEqual({ mode: "play", code: "ABCD45" });
  expect(roomPath("/cast")).toEqual({ mode: "cast", code: undefined });
  for (const route of ["play/duel-123", "summary/duel-123/2", "duel/duel-123?invite=1", "pick/id", "pool", "profile", ""]) {
    const path = publicPath(route);
    expect(roomPath(path)).toBeNull();
    expect(gamePath(path)).toBe(route);
  }
});
it("links to every category by slug without query strings", () => {
  for (const category of CATEGORIES) {
    const route = "pool/play?category=" + encodeURIComponent(category.sv);
    expect(publicPath(route)).toEqual("/pool/play/" + category.id);
    expect(gamePath(publicPath(route))).toEqual(route);
  }
});
it("only enables the real receiver on the production origin", () => {
  expect(defaultCastID("https://whoswiser.com")).toBe("DF92C4B2");
  expect(defaultCastID("https://whoswiser.com.example.org")).toBe("");
  expect(defaultCastID("http://localhost:8787")).toBe("");
});
