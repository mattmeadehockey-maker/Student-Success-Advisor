import { describe, expect, it } from "vitest";
import { PLAN_TABS, planTabFromParam } from "./plan-tabs";

describe("plan tabs", () => {
  it("starts with This week and falls back to it", () => {
    expect(PLAN_TABS[0].id).toBe("week");
    expect(planTabFromParam(undefined).id).toBe("week");
    expect(planTabFromParam("nope").id).toBe("week");
    expect(planTabFromParam("month").id).toBe("month");
    expect(planTabFromParam(["semester"]).id).toBe("semester");
  });
});
