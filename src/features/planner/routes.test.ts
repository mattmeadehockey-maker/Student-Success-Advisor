import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PLAN_BLURB, PLANNER_TABS } from "./routes";

const root = path.resolve(__dirname, "../../..");

describe("Planner tabs", () => {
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

  it("has a page for every tab", () => {
    for (const t of PLANNER_TABS) {
      const page = path.join(root, "src/app/(app)/planner/(tabs)", t.href.replace(/^\/planner\/?/, ""), "page.tsx");
      expect(fs.existsSync(page), t.href).toBe(true);
    }
  });
});
