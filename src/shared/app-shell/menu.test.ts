import { describe, expect, it } from "vitest";
import { buildMenu, destinations, isChildActive, isItemActive, locate } from "./menu";

const courses = [
  { id: "c1", code: "CHEM 201", color: "#c9674d" },
  { id: "c2", code: "ECON 101", color: "#3f78c0" },
];
const menu = buildMenu(courses);
const item = (id: string) => menu.find((m) => m.id === id)!;

describe("menu", () => {
  it("lists the courses of the semester under Courses", () => {
    expect(item("courses").children?.map((c) => c.label)).toEqual(["All courses", "CHEM 201", "ECON 101"]);
  });

  it("matches Advisor on the home page only", () => {
    expect(isItemActive("/", item("advisor"))).toBe(true);
    expect(isItemActive("/courses", item("advisor"))).toBe(false);
  });

  it("keeps a section active on pages beneath it", () => {
    expect(isItemActive("/courses/c1", item("courses"))).toBe(true);
    expect(isItemActive("/settings/grading", item("settings"))).toBe(true);
    expect(isItemActive("/planner/calendar", item("plan"))).toBe(true);
  });

  it("tells All courses apart from one course", () => {
    const [all, chem] = item("courses").children!;
    expect(isChildActive("/courses", null, all)).toBe(true);
    expect(isChildActive("/courses/c1", null, all)).toBe(false);
    expect(isChildActive("/courses/c1", null, chem)).toBe(true);
  });

  it("picks the Plan entry from the view, defaulting to this week", () => {
    const [week, semester] = item("plan").children!;
    expect(isChildActive("/planner/plan", null, week)).toBe(true);
    expect(isChildActive("/planner/plan", "week", week)).toBe(true);
    expect(isChildActive("/planner/plan", "semester", week)).toBe(false);
    expect(isChildActive("/planner/plan", "semester", semester)).toBe(true);
  });

  it("finds the section and entry for the breadcrumb", () => {
    const found = locate(menu, "/settings/account", null);
    expect(found?.item.id).toBe("settings");
    expect(found?.child?.label).toBe("Account");
    expect(locate(menu, "/nowhere", null)).toBeUndefined();
  });

  it("offers every section and entry to the jump-to search", () => {
    const all = destinations(menu);
    expect(all.some((d) => d.label === "Grading scale" && d.group === "Settings")).toBe(true);
    expect(all.filter((d) => d.label === "Courses")).toHaveLength(1);
  });
});
