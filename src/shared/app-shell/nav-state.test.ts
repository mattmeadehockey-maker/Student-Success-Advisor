import { describe, expect, it } from "vitest";
import { moveHref, orderedHrefs } from "./nav-state";

const DEFAULTS = ["/courses", "/plan", "/", "/statistics", "/settings"];

describe("orderedHrefs", () => {
  it("keeps the default order with nothing saved or something unreadable", () => {
    expect(orderedHrefs(DEFAULTS, null)).toEqual(DEFAULTS);
    expect(orderedHrefs(DEFAULTS, "nope")).toEqual(DEFAULTS);
    expect(orderedHrefs(DEFAULTS, [1, null, {}])).toEqual(DEFAULTS);
  });

  it("follows the saved order", () => {
    expect(orderedHrefs(DEFAULTS, ["/settings", "/", "/courses", "/plan", "/statistics"])).toEqual([
      "/settings",
      "/",
      "/courses",
      "/plan",
      "/statistics",
    ]);
  });

  it("drops links that no longer exist, ignores repeats, and appends new links at the end", () => {
    expect(orderedHrefs(DEFAULTS, ["/old", "/plan", "/plan", "/courses"])).toEqual([
      "/plan",
      "/courses",
      "/",
      "/statistics",
      "/settings",
    ]);
  });
});

describe("moveHref", () => {
  it("moves a link up, down and to the ends", () => {
    expect(moveHref(DEFAULTS, "/settings", 0)).toEqual(["/settings", "/courses", "/plan", "/", "/statistics"]);
    expect(moveHref(DEFAULTS, "/courses", 2)).toEqual(["/plan", "/", "/courses", "/statistics", "/settings"]);
    expect(moveHref(DEFAULTS, "/plan", 99)).toEqual(["/courses", "/", "/statistics", "/settings", "/plan"]);
    expect(moveHref(DEFAULTS, "/plan", -5)).toEqual(["/plan", "/courses", "/", "/statistics", "/settings"]);
  });

  it("leaves the order alone for an unknown link", () => {
    expect(moveHref(DEFAULTS, "/nope", 1)).toEqual(DEFAULTS);
  });
});
