import { describe, expect, it } from "vitest";
import { computeGpa, DEFAULT_SCALE_ROWS } from "@/shared/gpa";
import { currentGrade, letterFor } from "@/shared/grades";
import { gpaWaterfall, lostItems, performanceByKind, pointsLost } from "./points-lost";
import {
  buildEmptySemester,
  buildSemester,
  course,
  FIXTURE_START,
  FIXTURE_TIME_ZONE,
} from "@/shared/stats/test-fixtures";
import { DEFAULT_GRADE_SCALE, LEADERBOARD_SIZE } from "@/shared/config";

const ctx = { timeZone: FIXTURE_TIME_ZONE, semesterStart: FIXTURE_START };
const rows = [...DEFAULT_SCALE_ROWS];

describe("gpaWaterfall", () => {
  const semester = buildSemester();
  const result = gpaWaterfall(semester, rows, ctx);

  it("steps down from the top of the scale to the semester GPA, one counted course at a time", () => {
    expect(result.top).toBe(4);
    const expected = computeGpa(
      semester.map((c) => ({
        id: c.id,
        code: c.code,
        targetGrade: c.targetGrade,
        gradedCredits: c.gradedCredits,
        letter: letterFor(currentGrade(c.input).percent, [...DEFAULT_GRADE_SCALE]),
      })),
      rows,
    );
    expect(result.gpa).toBe(expected.gpa);
    expect(result.credits).toBe(expected.credits);
    const lost = result.steps.reduce((s, x) => s + x.loss, 0);
    expect(result.top - lost).toBeCloseTo(result.gpa!, 2);
  });

  it("lists the biggest loss first and weights it by credits", () => {
    const losses = result.steps.map((s) => s.loss);
    expect(losses).toEqual([...losses].sort((a, b) => b - a));
    const step = result.steps[0];
    expect(step.loss).toBeCloseTo((step.credits * (4 - step.gradePoints)) / result.credits);
  });

  it("leaves out courses the GPA leaves out, and says why", () => {
    expect(result.steps.map((s) => s.code)).not.toContain("SEM 100");
    expect(result.skipped).toEqual(
      expect.arrayContaining([
        { code: "SEM 100", reason: "Pass / Fail" },
        { code: "NEW 101", reason: "nothing graded yet" },
      ]),
    );
  });

  it("uses the top of the student's own scale, not a fixed 4.0", () => {
    const five = rows.map((r) => ({ ...r, points: r.points * 1.25 }));
    expect(gpaWaterfall(semester, five, ctx).top).toBe(5);
  });

  it("has nothing to show without a counted course", () => {
    const none = gpaWaterfall(buildEmptySemester(), rows, ctx);
    expect(none).toMatchObject({ gpa: null, steps: [], sample: 0, takeaway: null });
  });

  it("names the only course below the top of the scale", () => {
    const make = (id: string, percent: number) =>
      course(id, id.toUpperCase(), "#000", {
        credits: 3,
        categories: [{ name: "Homework", weight: 100 }],
        items: [1, 2, 3, 4, 5].map((i) => ({ title: `H${i}`, category: "Homework", percent, week: i })),
      });
    const r = gpaWaterfall([make("a", 100), make("b", 85)], rows, ctx);
    expect(r.steps[0].code).toBe("B");
    expect(r.takeaway).toBe("B (B) is the only course below the top of your scale, costing 0.50 GPA points.");
  });

  it("says so when every course is at the top", () => {
    const perfect = [
      course("p", "PERF 100", "#000", {
        credits: 3,
        categories: [{ name: "Homework", weight: 100 }],
        items: [1, 2, 3, 4, 5].map((i) => ({ title: `H${i}`, category: "Homework", percent: 100, week: i })),
      }),
    ];
    const r = gpaWaterfall(perfect, rows, ctx);
    expect(r.gpa).toBe(4);
    expect(r.takeaway).toBe("Every course that counts is at the top of your scale (4.00).");
  });
});

describe("lostItems", () => {
  const simple = (
    categories: { name: string; weight: number; dropLowest?: number }[],
    items: {
      title: string;
      category: string;
      percent: number | null;
      week: number;
      extraCredit?: boolean;
      status?: "missing";
    }[],
  ) => course("c", "C 100", "#000", { credits: 3, categories, items });

  it("is what the final grade would gain had the item been perfect", () => {
    const c = simple(
      [
        { name: "Homework", weight: 50 },
        { name: "Exams", weight: 50 },
      ],
      [
        { title: "HW 1", category: "Homework", percent: 80, week: 1 },
        { title: "Exam 1", category: "Exams", percent: 90, week: 2 },
      ],
    );
    const lost = Object.fromEntries(lostItems(c, ctx).map((i) => [i.title, i.lost]));
    expect(lost["HW 1"]).toBeCloseTo(10); // 20% of a 50% category
    expect(lost["Exam 1"]).toBeCloseTo(5);
  });

  it("counts a missing assignment as a full loss", () => {
    const c = simple(
      [{ name: "Homework", weight: 100 }],
      [
        { title: "HW 1", category: "Homework", percent: 100, week: 1 },
        { title: "HW 2", category: "Homework", percent: 0, week: 2, status: "missing" },
      ],
    );
    expect(lostItems(c, ctx)).toHaveLength(1);
    expect(lostItems(c, ctx)[0]).toMatchObject({ title: "HW 2", lost: 50 });
  });

  it("charges nothing for a dropped item, extra credit or a perfect score", () => {
    const c = simple(
      [{ name: "Homework", weight: 100, dropLowest: 1 }],
      [
        { title: "HW 1", category: "Homework", percent: 50, week: 1 }, // dropped
        { title: "HW 2", category: "Homework", percent: 90, week: 2 },
        { title: "HW 3", category: "Homework", percent: 100, week: 3 },
        { title: "Bonus", category: "Homework", percent: 40, week: 4, extraCredit: true },
      ],
    );
    const items = lostItems(c, ctx);
    expect(items.map((i) => i.title)).toEqual(["HW 2"]);
    // Two kept items: HW 2 is half the category, so 10% lost on it is 5 points.
    expect(items[0].lost).toBeCloseTo(5);
  });

  it("reports the share of the final grade each item is worth", () => {
    const c = simple(
      [{ name: "Homework", weight: 100 }],
      [
        { title: "HW 1", category: "Homework", percent: 50, week: 1 },
        { title: "HW 2", category: "Homework", percent: 100, week: 2 },
      ],
    );
    expect(lostItems(c, ctx)[0].share).toBeCloseTo(50);
  });
});

describe("pointsLost", () => {
  const result = pointsLost(buildSemester(), ctx);

  it("ranks the biggest leaks across all courses, at most five", () => {
    expect(result.top.length).toBeLessThanOrEqual(LEADERBOARD_SIZE);
    const lost = result.top.map((i) => i.lost);
    expect(lost).toEqual([...lost].sort((a, b) => b - a));
    expect(result.top.every((i) => i.lost > 0)).toBe(true);
  });

  it("names the biggest one, and its course", () => {
    expect(result.takeaway).toContain(`${result.top[0].title} in ${result.top[0].code} cost the most`);
  });

  it("finds nothing in an empty semester", () => {
    expect(pointsLost(buildEmptySemester(), ctx)).toMatchObject({ top: [], total: 0, sample: 0, takeaway: null });
  });
});

describe("performanceByKind", () => {
  const result = performanceByKind(buildSemester(), ctx);
  const row = (type: string) => result.rows.find((r) => r.type === type)!;

  it("averages each kind of work across courses, leaving out extra credit", () => {
    expect(row("exam").count).toBe(4);
    expect(row("exam").avg).toBeCloseTo(77.75);
    expect(row("homework").count).toBe(18); // FIN's extra credit is not counted
  });

  it("splits the lost points between types so the shares add up to 100", () => {
    const total = result.rows.reduce((s, r) => s + r.lostShare, 0);
    expect(total).toBeCloseTo(100);
  });

  it("lists types in a fixed order, skipping ones with no work", () => {
    const types = result.rows.map((r) => r.type);
    const order = ["exam", "quiz", "homework", "project", "participation", "other"];
    expect(types).toEqual(order.filter((t) => types.includes(t as never)));
  });

  it("has nothing for an empty semester", () => {
    expect(performanceByKind(buildEmptySemester(), ctx)).toEqual({ rows: [], takeaway: null, sample: 0 });
  });
});
