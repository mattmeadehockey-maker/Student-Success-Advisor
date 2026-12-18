import { describe, expect, it } from "vitest";
import { signedOutRoute } from "./signed-out-route";

describe("signedOutRoute", () => {
  it("sends a signed-out visit to the home page to the landing page", () => {
    expect(signedOutRoute("/")).toEqual({ kind: "redirect", to: "/welcome" });
  });

  it("sends every other private page to sign-in", () => {
    for (const path of ["/gradebook", "/calendar", "/journal", "/settings", "/owner", "/courses/3", "/welcome/x"]) {
      expect(signedOutRoute(path)).toEqual({ kind: "redirect", to: "/login" });
    }
  });

  it("leaves the public pages open, including the landing pages", () => {
    for (const path of [
      "/welcome",
      "/babson",
      "/login",
      "/login/verify",
      "/signup",
      "/healthz",
      "/privacy",
      "/terms",
      "/verify",
    ]) {
      expect(signedOutRoute(path)).toEqual({ kind: "allow" });
    }
  });
});

describe("signedOutRoute and shared-grades links", () => {
  it("opens /share/<token> signed out, and nothing look-alike", () => {
    const token = "a".repeat(43);
    expect(signedOutRoute(`/share/${token}`)).toEqual({ kind: "allow" });
    for (const path of [
      "/share",
      "/share/",
      `/share/${token}x`,
      "/share/short",
      `/share/${token}/more`,
      `/xshare/${token}`,
    ])
      expect(signedOutRoute(path)).toEqual({ kind: "redirect", to: "/login" });
  });
});

describe("signedOutRoute and link previews", () => {
  it("lets the share-card images load without a session, and nothing look-alike", () => {
    for (const path of ["/opengraph-image", "/twitter-image", "/opengraph-image-1a2b3c"]) {
      expect(signedOutRoute(path)).toEqual({ kind: "allow" });
    }
    for (const path of ["/opengraph-image/x", "/opengraph-images", "/xopengraph-image", "/opengraph-image-"]) {
      expect(signedOutRoute(path)).toEqual({ kind: "redirect", to: "/login" });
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

describe("signedOutRoute and school join pages", () => {
  it("opens /join/<school> signed out, and nothing look-alike", () => {
    expect(signedOutRoute("/join/babson-college")).toEqual({ kind: "allow" });
    expect(signedOutRoute("/join/babson-college/advisor")).toEqual({ kind: "allow" });
    expect(signedOutRoute("/join/0f3a4c2e-4d01-4071-b03d-678523d72b0c")).toEqual({ kind: "allow" });
    for (const path of ["/join", "/join/", "/join/babson/more", "/xjoin/babson", `/join/${"a".repeat(81)}`])
      expect(signedOutRoute(path)).toEqual({ kind: "redirect", to: "/login" });
  });
});

describe("signedOutRoute and institution setup links", () => {
  it("opens /institution-setup/<token> and the old /school-setup/<token> signed out, and nothing look-alike", () => {
    const token = "a".repeat(43);
    expect(signedOutRoute(`/institution-setup/${token}`)).toEqual({ kind: "allow" });
    expect(signedOutRoute(`/school-setup/${token}`)).toEqual({ kind: "allow" });
    for (const path of [
      "/institution-setup",
      `/institution-setup/${"a".repeat(42)}`,
      `/institution-setup/${token}/x`,
      `/x-setup/${token}`,
    ])
      expect(signedOutRoute(path)).toEqual({ kind: "redirect", to: "/login" });
  });
});

describe("signedOutRoute and the pilot page", () => {
  it("opens /pilot signed out", () => {
    expect(signedOutRoute("/pilot")).toEqual({ kind: "allow" });
  });
});
