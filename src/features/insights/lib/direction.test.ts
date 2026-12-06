import { describe, expect, it } from "vitest";
import { improvingOrSlipping } from "./direction";
import { buildEmptySemester, course, FIXTURE_START, FIXTURE_TIME_ZONE } from "@/shared/stats/test-fixtures";

const ctx = { timeZone: FIXTURE_TIME_ZONE, semesterStart: FIXTURE_START };

function homework(id: string, scores: number[]) {
  return course(id, id.toUpperCase(), "#000", {
    credits: 3,
    categories: [{ name: "Homework", weight: 100 }],
    items: scores.map((percent, i) => ({ title: `Work ${i + 1}`, category: "Homework", percent, week: i + 1 })),
  });
}

describe("improvingOrSlipping", () => {
  it("compares the average of the older half of the scores with the newer half", () => {
    const row = improvingOrSlipping([homework("a", [70, 74, 82, 86])], ctx).rows[0];
    expect(row.first).toBeCloseTo(72);
    expect(row.second).toBeCloseTo(84);
    expect(row.change).toBeCloseTo(12);
    expect(row.kind).toBe("improving");
  });

  it("leaves out the middle score when there is an odd number", () => {
    const row = improvingOrSlipping([homework("a", [60, 60, 100, 80, 80])], ctx).rows[0];
    expect(row.first).toBeCloseTo(60);
    expect(row.second).toBeCloseTo(80);
  });

  it("calls a small change steady and a drop slipping, and sorts the best first", () => {
    const result = improvingOrSlipping(
      [homework("flat", [80, 81, 80, 81]), homework("down", [90, 90, 80, 80]), homework("up", [70, 70, 90, 90])],
      ctx,
    );
    expect(result.rows.map((r) => [r.code, r.kind])).toEqual([
      ["UP", "improving"],
      ["FLAT", "steady"],
      ["DOWN", "slipping"],
    ]);
    expect(result.takeaway).toContain("UP is improving");
    expect(result.takeaway).toContain("DOWN is slipping");
  });

  it("needs at least four scores in a course", () => {
    expect(improvingOrSlipping([homework("a", [70, 80, 90])], ctx).rows).toEqual([]);
    expect(improvingOrSlipping(buildEmptySemester(), ctx)).toMatchObject({ rows: [], takeaway: null });
  });
});
