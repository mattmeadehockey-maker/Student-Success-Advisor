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
    for (const path of ["/welcome", "/babson", "/login", "/signup", "/healthz", "/privacy", "/terms", "/verify"]) {
      expect(signedOutRoute(path)).toEqual({ kind: "allow" });
    }
  });
});

describe("signedOutRoute with a demo cookie", () => {
  it("lets a demo visitor open the app's pages", () => {
    for (const path of ["/", "/gradebook", "/calendar", "/demo/read-only", "/settings"]) {
      expect(signedOutRoute(path, true)).toEqual({ kind: "allow" });
    }
  });

  it("opens /demo to everyone, and gives no extra access without the cookie", () => {
    expect(signedOutRoute("/demo")).toEqual({ kind: "allow" });
    expect(signedOutRoute("/gradebook", false)).toEqual({ kind: "redirect", to: "/login" });
    expect(signedOutRoute("/demo/read-only")).toEqual({ kind: "redirect", to: "/login" });
  });
});
