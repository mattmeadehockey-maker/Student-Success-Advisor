import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GRADEBOOK_TABS, gradebookTabOf } from "./routes";

const root = path.resolve(__dirname, "../../..");
const config = fs.readFileSync(path.join(root, "next.config.ts"), "utf8");

describe("Gradebook tabs", () => {
  it("has Courses, GPA and Degree, with Courses as the default", () => {
    expect(GRADEBOOK_TABS.map((t) => t.id)).toEqual(["courses", "gpa", "degree"]);
    expect(gradebookTabOf("degree")).toBe("degree");
    expect(gradebookTabOf(undefined)).toBe("courses");
    expect(gradebookTabOf("nonsense")).toBe("courses");
    expect(gradebookTabOf(["gpa", "courses"])).toBe("gpa");
  });

  it("sends the old Habits tab to GPA (the habit now lives on the Advisor page)", () => {
    expect(gradebookTabOf("habits")).toBe("gpa");
    expect(config).toContain(
      `{ source: "/gradebook", has: [habitsTab], destination: "/gradebook?tab=gpa", permanent: false }`,
    );
    expect(fs.existsSync(path.join(root, "src/features/progress/components/habits-tab.tsx"))).toBe(false);
  });

  it("has pages for the Gradebook and the Calendar", () => {
    for (const p of ["gradebook", "calendar"]) {
      expect(fs.existsSync(path.join(root, "src/app/(app)", p, "page.tsx")), p).toBe(true);
    }
  });

  it("sends the old Courses, Progress and Plan addresses to their new homes", () => {
    expect(config).toContain(`{ source: "/courses", destination: "/gradebook", permanent: false }`);
    expect(config).toContain(`{ source: "/progress", destination: "/gradebook?tab=gpa", permanent: false }`);
    expect(config).toContain(`{ source: "/planner/plan", destination: "/calendar", permanent: false }`);
    expect(config).toContain(`{ source: "/planner/calendar", destination: "/calendar", permanent: false }`);
  });
});
