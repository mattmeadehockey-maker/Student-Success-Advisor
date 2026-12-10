import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { pageVisits } from "@/shared/db/schema";
import { MAX_SOURCES_PER_DAY, looksLikeBot, recordVisit, visitSource, visitSummary } from "./visits";

const NOW = new Date("2026-12-10T12:00:00Z");
let db: Db;
beforeEach(() => {
  db = openDb(":memory:");
});

describe("visitSource", () => {
  it("prefers a valid ref code, then the referring site's name, else direct", () => {
    expect(visitSource("FinClub", "https://www.google.com/search?q=x", "studentsuccessadvisor.com")).toBe(
      "ref:finclub",
    );
    expect(visitSource("bad code!", "https://www.google.com/search?q=x", "studentsuccessadvisor.com")).toBe(
      "site:google.com",
    );
    expect(visitSource(null, "https://t.co/abc", null)).toBe("site:t.co");
    expect(visitSource(null, "", "x.com")).toBe("direct");
    expect(visitSource(null, "not a url", "x.com")).toBe("direct");
    expect(visitSource(null, 42, "x.com")).toBe("direct");
  });
  it("treats our own address as direct, and never keeps a path or query", () => {
    expect(visitSource(null, "https://www.studentsuccessadvisor.com/login?x=1", "studentsuccessadvisor.com")).toBe(
      "direct",
    );
    expect(visitSource(null, "https://example.org/private/path?token=secret", "x.com")).toBe("site:example.org");
  });
});

describe("looksLikeBot", () => {
  it("flags crawlers, link previews and empty agents, not browsers", () => {
    expect(looksLikeBot("Googlebot/2.1")).toBe(true);
    expect(looksLikeBot("Slackbot-LinkExpanding 1.0")).toBe(true);
    expect(looksLikeBot(null)).toBe(true);
    expect(looksLikeBot("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1")).toBe(false);
  });
});

describe("recordVisit", () => {
  it("counts one row per day, page and source, and ignores pages that aren't listed", () => {
    expect(recordVisit(db, { page: "/welcome", source: "direct" }, NOW)).toBe(true);
    recordVisit(db, { page: "/welcome", source: "direct" }, NOW);
    recordVisit(db, { page: "/signup", source: "ref:finclub" }, NOW);
    expect(recordVisit(db, { page: "/admin", source: "direct" }, NOW)).toBe(false);
    expect(recordVisit(db, { page: { x: 1 }, source: "direct" }, NOW)).toBe(false);
    expect(
      db
        .select()
        .from(pageVisits)
        .all()
        .map((r) => [r.page, r.source, r.count])
        .sort(),
    ).toEqual([
      ["/signup", "ref:finclub", 1],
      ["/welcome", "direct", 2],
    ]);
  });

  it("keeps the table small: sources past the daily cap are counted together", () => {
    for (let i = 0; i < MAX_SOURCES_PER_DAY + 20; i++)
      recordVisit(db, { page: "/welcome", source: `site:s${i}.com` }, NOW);
    const sources = new Set(
      db
        .select()
        .from(pageVisits)
        .all()
        .map((r) => r.source),
    );
    expect(sources.size).toBe(MAX_SOURCES_PER_DAY + 1);
    expect(sources.has("site:other")).toBe(true);
  });

  it("stores no person-level fields", () => {
    recordVisit(db, { page: "/login", source: "direct" }, NOW);
    expect(Object.keys(db.select().from(pageVisits).get()!).sort()).toEqual(["count", "day", "page", "source"]);
  });
});

describe("visitSummary", () => {
  it("totals the last 7 and 30 days and ranks sources", () => {
    const at = (d: number) => new Date(NOW.getTime() - d * 86_400_000);
    recordVisit(db, { page: "/welcome", source: "ref:a" }, at(1));
    recordVisit(db, { page: "/welcome", source: "ref:a" }, at(10));
    recordVisit(db, { page: "/welcome", source: "site:b.com" }, at(10));
    recordVisit(db, { page: "/welcome", source: "site:b.com" }, at(40));
    recordVisit(db, { page: "/login", source: "direct" }, at(2));
    const s = visitSummary(db, NOW);
    expect(s.pages.find((p) => p.page === "/welcome")).toMatchObject({ last7: 1, last30: 3 });
    expect(s.sources).toEqual([
      { source: "ref:a", last30: 2 },
      { source: "site:b.com", last30: 1 },
    ]);
  });
});
