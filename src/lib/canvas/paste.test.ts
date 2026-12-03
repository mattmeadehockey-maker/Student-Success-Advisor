import { describe, expect, it } from "vitest";
import { checkCanvasPaste, checkCanvasToken, parseCanvasLink, siteOfFeed } from "./paste";

const FEED = "https://school.instructure.com/feeds/calendars/user_AbCd1234.ics";

describe("parseCanvasLink", () => {
  it("recognises a calendar feed, including webcal:// and stray quotes", () => {
    expect(parseCanvasLink(FEED)).toEqual({ ok: true, kind: "feed", url: FEED });
    expect(parseCanvasLink(`  "${FEED}"  `)).toEqual({ ok: true, kind: "feed", url: FEED });
    expect(parseCanvasLink(FEED.replace("https:", "webcal:"))).toEqual({ ok: true, kind: "feed", url: FEED });
  });

  it("reduces any page inside Canvas to the site address", () => {
    expect(parseCanvasLink("https://school.instructure.com/courses/123/assignments?x=1")).toEqual({
      ok: true,
      kind: "site",
      url: "https://school.instructure.com",
    });
  });

  it("refuses anything that isn't an ordinary https Canvas address", () => {
    for (const bad of [
      "",
      "not a link",
      "http://school.instructure.com",
      "ftp://school.instructure.com/x.ics",
      "https://user:pw@school.instructure.com",
      "https://school.instructure.com:8443",
      "https://localhost/feeds/calendars/user_1.ics",
      "https://127.0.0.1",
      "https://169.254.169.254/latest/meta-data",
      "https://10.0.0.5",
      "https://[::1]/",
      "https://2130706433/",
      "https://intranet/",
      "https://printer.local/",
      "https://canvas.internal/",
      "x".repeat(2500),
    ]) {
      expect(parseCanvasLink(bad), bad.slice(0, 40)).toMatchObject({ ok: false });
    }
  });
});

describe("checkCanvasToken", () => {
  it("trims and checks the shape", () => {
    expect(checkCanvasToken(" 1234~abcdefghijklmnop ")).toEqual({ ok: true, token: "1234~abcdefghijklmnop" });
    expect(checkCanvasToken("short")).toMatchObject({ ok: false });
    expect(checkCanvasToken("has a space inside it")).toMatchObject({ ok: false });
    expect(checkCanvasToken("")).toMatchObject({ ok: false });
  });
});

describe("checkCanvasPaste", () => {
  it("sorts a feed pasted into either box", () => {
    expect(checkCanvasPaste({ links: ["", FEED], token: undefined })).toEqual({
      ok: true,
      siteUrl: undefined,
      feedUrl: FEED,
      token: undefined,
    });
  });

  it("accepts a feed, a site and a token together", () => {
    expect(
      checkCanvasPaste({ links: [FEED, "https://school.instructure.com/profile"], token: "1234~abcdefghijklmnop" }),
    ).toEqual({
      ok: true,
      siteUrl: "https://school.instructure.com",
      feedUrl: FEED,
      token: "1234~abcdefghijklmnop",
    });
  });

  it("rejects two different feeds or sites, and passes on a bad link's message", () => {
    expect(checkCanvasPaste({ links: [FEED, FEED.replace("AbCd1234", "Other")], token: "" })).toMatchObject({
      ok: false,
    });
    expect(
      checkCanvasPaste({ links: ["https://a.instructure.com", "https://b.instructure.com"], token: "" }),
    ).toMatchObject({
      ok: false,
    });
    expect(checkCanvasPaste({ links: ["http://school.instructure.com"], token: "" })).toMatchObject({ ok: false });
    expect(checkCanvasPaste({ links: [], token: "bad token here" })).toMatchObject({ ok: false });
  });

  it("allows everything empty (the action says what to paste)", () => {
    expect(checkCanvasPaste({ links: ["", " "], token: "" })).toMatchObject({ ok: true });
  });
});

describe("siteOfFeed", () => {
  it("names the Canvas site a feed comes from", () => {
    expect(siteOfFeed(FEED)).toBe("https://school.instructure.com");
  });
});
