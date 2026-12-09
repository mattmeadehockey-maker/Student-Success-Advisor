import { describe, expect, it, vi } from "vitest";
import {
  buildEmptySemester,
  buildSemester,
  course,
  FIXTURE_START,
  FIXTURE_TIME_ZONE,
} from "@/shared/stats/test-fixtures";
import { crunchWeeks } from "./crunch";

vi.mock("server-only", () => ({}));

const ctx = { timeZone: FIXTURE_TIME_ZONE, semesterStart: FIXTURE_START };

describe("score by how busy the week was", () => {
  it("compares light weeks with a crunch week and says which scores lower", () => {
    const hw = (title: string, week: number, percent: number | null, dueDay = 3) => ({
      title,
      category: "Homework",
      percent,
      week,
      dueDay,
    });
    const c = course("c1", "TEST 100", "#000", {
      credits: 3,
      categories: [{ name: "Homework", weight: 100 }],
      items: [
        // Week 1: five items due, scored low.
        ...[0, 1, 2, 3, 4].map((d) => hw(`Crunch ${d}`, 1, 60, d)),
        // Weeks 2 to 4: one item each, scored high.
        hw("Light A", 2, 92),
        hw("Light B", 3, 90),
        hw("Light C", 4, 94),
        // A later, ungraded item still counts toward its week's load but has no score.
        hw("Upcoming", 5, null),
      ],
    });
    const r = crunchWeeks([c], ctx);
    const by = Object.fromEntries(r.groups.map((g) => [g.id, g]));
    expect(by.crunch).toMatchObject({ weeks: 1, count: 5, avg: 60 });
    expect(by.light).toMatchObject({ weeks: 3, count: 3 });
    expect(by.busy.count).toBe(0);
    expect(r.takeaway).toContain("lowest in crunch weeks");
  });

  it("gives no takeaway without enough work, and handles an empty semester", () => {
    expect(crunchWeeks(buildEmptySemester(), ctx).graded).toBe(0);
    expect(crunchWeeks(buildEmptySemester(), ctx).takeaway).toBeNull();
    const r = crunchWeeks(buildSemester(), ctx);
    expect(r.groups).toHaveLength(3);
    expect(r.graded).toBeGreaterThan(0);
  });
});
