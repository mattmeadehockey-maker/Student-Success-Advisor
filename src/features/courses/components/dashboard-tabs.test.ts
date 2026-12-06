import { describe, expect, it } from "vitest";
import { DASHBOARD_TABS, dashboardTabFromParam, isPlanTab } from "./dashboard-tabs";

describe("dashboard tabs", () => {
  it("starts with Classes and falls back to it", () => {
    expect(DASHBOARD_TABS.map((t) => t.id)).toEqual(["classes", "week", "month", "semester"]);
    expect(dashboardTabFromParam(undefined).id).toBe("classes");
    expect(dashboardTabFromParam("nope").id).toBe("classes");
    expect(dashboardTabFromParam("month").id).toBe("month");
    expect(dashboardTabFromParam(["semester"]).id).toBe("semester");
  });

  it("treats everything but Classes as the plan", () => {
    expect(DASHBOARD_TABS.filter(isPlanTab).map((t) => t.id)).toEqual(["week", "month", "semester"]);
  });
});
