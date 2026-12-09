import { describe, expect, it } from "vitest";
import { signedOutRoute } from "./signed-out-route";

describe("signedOutRoute", () => {
  it("sends a signed-out visit to the home page to the landing page", () => {
    expect(signedOutRoute("/")).toEqual({ kind: "redirect", to: "/welcome" });
  });

  it("sends every other private page to sign-in", () => {
    for (const path of ["/gradebook", "/calendar", "/journal", "/settings", "/admin", "/courses/3", "/welcome/x"]) {
      expect(signedOutRoute(path)).toEqual({ kind: "redirect", to: "/login" });
    }
  });

  it("leaves the public pages open, including the landing pages", () => {
    for (const path of ["/welcome", "/babson", "/login", "/signup", "/healthz", "/privacy", "/verify"]) {
      expect(signedOutRoute(path)).toEqual({ kind: "allow" });
    }
  });
});
