import { describe, expect, it } from "vitest";
import { OLD_STATS_TABS, OLD_TAB_PAGE, oldStatsHref, oldStatsRedirects, oldStatsTab } from "./old-statistics";

describe("old Statistics tabs", () => {
  it("has unique ids and starts with Overview", () => {
    expect(new Set(OLD_STATS_TABS).size).toBe(OLD_STATS_TABS.length);
    expect(OLD_STATS_TABS[0]).toBe("summary");
    expect(OLD_STATS_TABS).toHaveLength(6);
  });

  it("falls back to Overview for a missing or unknown tab", () => {
    expect(oldStatsTab(undefined)).toBe("summary");
    expect(oldStatsTab("nonsense")).toBe("summary");
    expect(oldStatsTab("costs")).toBe("costs");
    expect(oldStatsTab(["trends", "costs"])).toBe("trends");
  });

  it("sends the even older tab ids to where their boxes went", () => {
    expect(oldStatsTab("standing")).toBe("summary");
    expect(oldStatsTab("patterns")).toBe("habits");
    expect(oldStatsTab("lost-points")).toBe("costs");
    expect(oldStatsTab("errors")).toBe("checks");
    expect(oldStatsTab("journal")).toBe("summary");
  });

  it("gives every old tab a new page", () => {
    expect(OLD_TAB_PAGE).toEqual({
      summary: "/",
      trends: "/insights/trends",
      costs: "/insights/lost-points",
      habits: "/insights/drivers",
      targets: "/planner",
      checks: "/data",
    });
  });

  it("links a box to its new page, following boxes that moved apart from their tab", () => {
    expect(oldStatsHref("habits", "busy-weeks")).toBe("/insights/drivers#busy-weeks");
    expect(oldStatsHref("costs", "costliest-assignments")).toBe("/insights/lost-points#costliest-assignments");
    expect(oldStatsHref("costs", "quiz-vs-exam")).toBe("/insights/drivers#quiz-vs-exam");
    expect(oldStatsHref("targets", "next-letter")).toBe("/planner#next-letter");
    expect(oldStatsHref("summary", "worth-most")).toBe("/planner#worth-most");
    expect(oldStatsHref("trends")).toBe("/insights/trends");
    expect(oldStatsHref("patterns", "class-spillover")).toBe("/insights/drivers#class-spillover");
  });
});

describe("old Statistics redirects", () => {
  const rules = oldStatsRedirects();
  /** The first rule that matches, as Next tries them in order (values are matched whole). */
  const follow = (path: string, query: Record<string, string>) =>
    rules.find(
      (r) => r.source === path && (r.has ?? []).every((h) => query[h.key] !== undefined && query[h.key] === h.value),
    )?.destination;

  it("sends each old tab, at both old addresses, to its new page", () => {
    for (const path of ["/statistics", "/insights/statistics"]) {
      expect(follow(path, { tab: "trends" })).toBe("/insights/trends");
      expect(follow(path, { tab: "costs" })).toBe("/insights/lost-points");
      expect(follow(path, { tab: "habits" })).toBe("/insights/drivers");
      expect(follow(path, { tab: "targets" })).toBe("/planner");
      expect(follow(path, { tab: "checks" })).toBe("/data");
      expect(follow(path, { tab: "summary" })).toBe("/");
      expect(follow(path, {})).toBe("/");
    }
  });

  it("follows the even older ids and All semesters", () => {
    expect(follow("/statistics", { tab: "patterns" })).toBe("/insights/drivers");
    expect(follow("/statistics", { tab: "errors" })).toBe("/data");
    expect(follow("/statistics", { tab: "summary", scope: "all" })).toBe("/insights/trends");
    expect(follow("/statistics", { scope: "all" })).toBe("/insights/trends");
    expect(follow("/statistics", { tab: "costs", scope: "all" })).toBe("/insights/lost-points");
  });

  it("ends each address with a catch-all, so nothing falls through to a missing page", () => {
    expect(rules.filter((r) => !r.has).map((r) => r.source)).toEqual(["/statistics", "/insights/statistics"]);
  });
});
