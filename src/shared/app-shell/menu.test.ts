import { describe, expect, it } from "vitest";
import { buildMenu, destinations, isChildActive, isItemActive, locate } from "./menu";

const courses = [
  { id: "c1", code: "CHEM 201", color: "#c9674d" },
  { id: "c2", code: "ECON 101", color: "#3f78c0" },
];
const menu = buildMenu(courses);
const item = (id: string) => menu.find((m) => m.id === id)!;

describe("menu", () => {
  it("lists the courses of the semester under Gradebook", () => {
    expect(item("gradebook").children?.map((c) => c.label)).toEqual(["All courses", "CHEM 201", "ECON 101"]);
  });

  it("matches Advisor on the home page only", () => {
    expect(isItemActive("/", item("advisor"))).toBe(true);
    expect(isItemActive("/gradebook", item("advisor"))).toBe(false);
  });

  it("keeps a section active on pages beneath it", () => {
    expect(isItemActive("/courses/c1", item("gradebook"))).toBe(true);
    expect(isItemActive("/settings/grading", item("settings"))).toBe(true);
    expect(isItemActive("/calendar", item("calendar"))).toBe(true);
  });

  it("tells All courses apart from one course", () => {
    const [all, chem] = item("gradebook").children!;
    expect(isChildActive("/gradebook", all)).toBe(true);
    expect(isChildActive("/courses/c1", all)).toBe(false);
    expect(isChildActive("/courses/c1", chem)).toBe(true);
  });

  it("has Advisor, Gradebook, Calendar, Journal and Settings in that order", () => {
    expect(menu.map((m) => m.label)).toEqual(["Advisor", "Gradebook", "Calendar", "Journal", "Settings"]);
  });

  it("finds the section and entry for the breadcrumb", () => {
    const found = locate(menu, "/settings/account");
    expect(found?.item.id).toBe("settings");
    expect(found?.child?.label).toBe("Account");
    expect(locate(menu, "/nowhere")).toBeUndefined();
  });

  it("offers every section and entry to the jump-to search", () => {
    const all = destinations(menu);
    expect(all.some((d) => d.label === "Grading scale" && d.group === "Settings")).toBe(true);
    expect(all.filter((d) => d.label === "Gradebook")).toHaveLength(1);
    expect(all.some((d) => d.label === "CHEM 201" && d.group === "Gradebook")).toBe(true);
  });
});
