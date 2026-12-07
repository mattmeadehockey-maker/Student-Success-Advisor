import { describe, expect, it } from "vitest";
import { OLD_STATS_TABS, OLD_TAB_PAGE, oldStatsHref, oldStatsTab } from "./old-statistics";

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
      trends: "/planner/insights",
      costs: "/planner/insights",
      habits: "/planner/insights",
      targets: "/planner/plan?view=semester",
      checks: "/settings/connections",
    });
  });

  it("links a box to its new page, following boxes that moved apart from their tab", () => {
    expect(oldStatsHref("habits", "busy-weeks")).toBe("/planner/insights#busy-weeks");
    expect(oldStatsHref("costs", "costliest-assignments")).toBe("/planner/insights#costliest-assignments");
    expect(oldStatsHref("targets", "next-letter")).toBe("/planner/plan?view=semester#next-letter");
    expect(oldStatsHref("summary", "worth-most")).toBe("/planner/plan?view=semester#worth-most");
    expect(oldStatsHref("checks", "grading-errors")).toBe("/settings/connections#grading-errors");
    expect(oldStatsHref("trends")).toBe("/planner/insights");
  });
});
