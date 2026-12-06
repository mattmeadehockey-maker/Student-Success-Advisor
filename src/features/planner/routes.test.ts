import { describe, expect, it } from "vitest";
import { PLAN_BLURB, PLANNER_TABS } from "./routes";
import { INSIGHTS_TABS } from "@/features/insights/routes";

describe("section tabs", () => {
  it("lists the Planner's tabs in order, Focus first and only active on its own address", () => {
    expect(PLANNER_TABS.map((t) => t.href)).toEqual([
      "/planner",
      "/planner/week",
      "/planner/month",
      "/planner/semester",
      "/planner/calendar",
    ]);
    expect(PLANNER_TABS[0]).toMatchObject({ label: "Focus", exact: true });
    expect(Object.keys(PLAN_BLURB)).toEqual(["week", "month", "semester"]);
  });

  it("lists Insights' tabs in the site map's order", () => {
    expect(INSIGHTS_TABS.map((t) => t.label)).toEqual(["Trends", "Drivers", "Lost points", "Records"]);
    expect(INSIGHTS_TABS.every((t) => t.href.startsWith("/insights/"))).toBe(true);
  });
});
