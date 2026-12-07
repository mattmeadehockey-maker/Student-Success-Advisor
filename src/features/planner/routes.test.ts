import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PLAN_VIEWS, PLANNER_TABS, planViewOf } from "./routes";

const root = path.resolve(__dirname, "../../..");

describe("Planner tabs", () => {
  it("lists the Planner's tabs in order, Calendar first", () => {
    expect(PLANNER_TABS.map((t) => t.href)).toEqual(["/planner/calendar", "/planner/plan", "/planner/insights"]);
  });

  it("has a page for every tab", () => {
    for (const t of PLANNER_TABS) {
      const page = path.join(root, "src/app/(app)/planner/(tabs)", t.href.replace(/^\/planner\/?/, ""), "page.tsx");
      expect(fs.existsSync(page), t.href).toBe(true);
    }
  });

  it("opens /planner on the Calendar", () => {
    const config = fs.readFileSync(path.join(root, "next.config.ts"), "utf8");
    expect(config).toContain(`{ source: "/planner", destination: "/planner/calendar", permanent: false }`);
  });
});

describe("Plan views", () => {
  it("has week, month and semester, with week as the default", () => {
    expect(PLAN_VIEWS.map((v) => v.id)).toEqual(["week", "month", "semester"]);
    expect(planViewOf(undefined)).toBe("week");
    expect(planViewOf("nonsense")).toBe("week");
    expect(planViewOf("month")).toBe("month");
    expect(planViewOf(["semester", "week"])).toBe("semester");
  });
});
