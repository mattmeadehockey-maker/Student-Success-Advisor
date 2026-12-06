import { describe, expect, it } from "vitest";
import { DEFAULT_SCALE_ROWS } from "@/shared/gpa";
import { stillWorthMost, whereHeaded } from "./outlook";
import {
  at,
  buildEmptySemester,
  course,
  FIXTURE_START,
  FIXTURE_TIME_ZONE,
  type ItemSpec,
} from "@/shared/stats/test-fixtures";

const ctx = { timeZone: FIXTURE_TIME_ZONE, semesterStart: FIXTURE_START };
const rows = [...DEFAULT_SCALE_ROWS];
const now = at(6);

function homework(id: string, scores: number[], left: number, options: { target?: string; credits?: number } = {}) {
  const items: ItemSpec[] = [
    ...scores.map((percent, i): ItemSpec => ({ title: `Work ${i + 1}`, category: "Homework", percent, week: i + 1 })),
    ...Array.from({ length: left }, (_, i): ItemSpec => ({
      title: `Work ${scores.length + i + 1}`,
      category: "Homework",
      percent: null,
      week: scores.length + i + 1,
    })),
  ];
  return course(id, id.toUpperCase(), "#000", {
    credits: options.credits ?? 3,
    target: options.target,
    categories: [{ name: "Homework", weight: 100 }],
    items,
  });
}

describe("stillWorthMost", () => {
  it("lists the biggest remaining work across courses by share of the grade", () => {
    const exam = course("e", "EXAM", "#111", {
      credits: 3,
      categories: [
        { name: "Homework", weight: 40 },
        { name: "Final", weight: 60 },
      ],
      items: [
        { title: "Homework 1", category: "Homework", percent: 90, week: 2 },
        { title: "Final Exam", category: "Final", percent: null, week: 12 },
      ],
    });
    const result = stillWorthMost([exam, homework("h", [80, 80], 4)], ctx, now);
    expect(result.items[0]).toMatchObject({ code: "EXAM", title: "Final Exam" });
    expect(result.items[0].share).toBeCloseTo(60);
    expect(result.items[1].share).toBeCloseTo(100 / 6); // six equal homework items, two graded and four left
    expect(result.takeaway).toContain("Final Exam in EXAM");
  });

  it("marks work that is past due and still ungraded as waiting", () => {
    const result = stillWorthMost([homework("h", [80, 80, 80, 80, 80], 4)], ctx, at(7));
    expect(result.items.find((i) => i.title === "Work 6")?.waiting).toBe(true);
    expect(result.items.find((i) => i.title === "Work 7")?.waiting).toBe(false);
  });

  it("is empty when no work is left", () => {
    expect(stillWorthMost([homework("h", [80, 90], 0)], ctx, now)).toMatchObject({ items: [], takeaway: null });
    expect(stillWorthMost(buildEmptySemester(), ctx, now).items).toEqual([]);
  });
});

describe("whereHeaded", () => {
  it("projects each course using what the rest of the work is likely to score", () => {
    // 60, 80, 90, 90, 90 = 82 (B-); two left, recent average 90 -> (410 + 180) / 7 = 84.3 (B).
    const result = whereHeaded([homework("a", [60, 80, 90, 90, 90], 2)], rows, ctx);
    const row = result.rows[0];
    expect(row).toMatchObject({ letter: "B-", projectedLabel: "B", direction: "up" });
    expect(row.projectedPercent).toBeCloseTo(84.29, 1);
    expect(row.assumed).toBeCloseTo(90);
  });

  it("keeps the grade as it is when no work is left", () => {
    const row = whereHeaded([homework("a", [60, 80, 90, 90, 90], 0)], rows, ctx).rows[0];
    expect(row).toMatchObject({ assumed: null, direction: "same", projectedLabel: "B-" });
  });

  it("works out the projected semester GPA", () => {
    // B- (2.67) now and B (3.00) projected, one class.
    const result = whereHeaded([homework("a", [60, 80, 90, 90, 90], 2)], rows, ctx);
    expect(result.gpaNow).toBeCloseTo(2.67, 2);
    expect(result.gpaProjected).toBeCloseTo(3.0, 2);
    expect(result.takeaway).toContain("3.00");
  });

  it("shows Pass or Fail for a Pass / Fail course and leaves it out of the GPA", () => {
    const result = whereHeaded([homework("p", [80, 80, 80, 80], 2, { target: "Pass" })], rows, ctx);
    expect(result.rows[0]).toMatchObject({ passFail: true, projectedLabel: "Pass" });
    expect(result.gpaNow).toBeNull();
  });

  it("is empty with no graded work", () => {
    expect(whereHeaded(buildEmptySemester(), rows, ctx)).toMatchObject({ rows: [], takeaway: null });
  });
});
