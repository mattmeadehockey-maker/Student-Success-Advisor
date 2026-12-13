import { describe, expect, it } from "vitest";
import { buildMenu, isChildActive, isItemActive, locate } from "./menu";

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

  it("has Advisor, Gradebook, Calendar, Journal, Files, Settings, Notifications and Demo in that order", () => {
    expect(menu.map((m) => m.label)).toEqual([
      "Advisor",
      "Gradebook",
      "Calendar",
      "Journal",
      "Files",
      "Settings",
      "Notifications",
      "Demo",
    ]);
  });

  it("lists the settings pages under their page titles, hiding course settings from the sidebar", () => {
    const shown = item("settings")
      .children!.filter((c) => !c.hidden)
      .map((c) => c.label);
    expect(shown).toEqual([
      "Overview",
      "You",
      "School site",
      "Syllabi and transcript",
      "Grades and GPA",
      "Alerts and sharing",
      "Privacy",
      "Your own AI key",
      "Checks and backups",
    ]);
  });

  it("finds the section and entry for the breadcrumb", () => {
    const found = locate(menu, "/settings/account");
    expect(found?.item.id).toBe("settings");
    expect(found?.child?.label).toBe("You");
    expect(locate(menu, "/settings/courses/c1")?.child?.label).toBe("Course settings");
    expect(locate(menu, "/nowhere")).toBeUndefined();
  });

  it("puts Demo right below Notifications, and leaves it out while already in a demo", () => {
    expect(menu.map((m) => m.id).slice(-2)).toEqual(["notifications", "demo"]);
    expect(locate(menu, "/preview")?.item.id).toBe("demo");
    expect(buildMenu(courses, { inDemo: true }).some((m) => m.id === "demo")).toBe(false);
  });

  it("cuts the menu to Settings and Notifications for an office-only advisor", () => {
    expect(buildMenu(courses, { officeOnly: true }).map((m) => m.id)).toEqual(["settings", "notifications"]);
  });
});
