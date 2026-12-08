import { describe, expect, it } from "vitest";
import { isExamTitle, weekLoad } from "./load";
import { priorityReasons, priorityScore, type PriorityInput } from "./priority";
import { PRIORITY_WEIGHTS } from "@/shared/config";

const NY = "America/New_York";
const NOW = new Date("2026-12-02T17:00:00Z"); // Wed noon NY

const base: PriorityInput = {
  dueAt: new Date("2026-12-03T15:00:00Z"), // tomorrow
  shareOfFinal: 10,
  currentPercent: 85,
  targetPercent: 87,
  estimatedHours: 3,
};

describe("priorityScore", () => {
  it("computes each factor as documented", () => {
    const r = priorityScore(base, NOW, NY);
    expect(r.daysUntilDue).toBe(1);
    expect(r.factors.urgency).toBeCloseTo(0.5, 9); // 1 / (1 + 1)
    expect(r.factors.gradeWeight).toBeCloseTo(0.5, 9); // 10 / 20
    expect(r.factors.targetGap).toBeCloseTo(0.2, 9); // (87 − 85) / 10
    expect(r.factors.effort).toBeCloseTo(0.5, 9); // 3h / 2 days / 3
    // 0.4·0.5 + 0.3·0.5 + 0.2·0.2 + 0.1·0.5 = 0.2 + 0.15 + 0.04 + 0.05
    expect(r.score).toBeCloseTo(0.44, 9);
  });

  it("ranks sooner, heavier, further-behind items higher", () => {
    const s = (p: Partial<PriorityInput>) => priorityScore({ ...base, ...p }, NOW, NY).score;
    expect(s({ dueAt: new Date("2026-12-02T23:00:00Z") })).toBeGreaterThan(s({}));
    expect(s({ shareOfFinal: 25 })).toBeGreaterThan(s({}));
    expect(s({ currentPercent: 75 })).toBeGreaterThan(s({}));
    expect(s({ estimatedHours: 8 })).toBeGreaterThan(s({}));
  });

  it("treats overdue as maximally urgent and undated as not urgent", () => {
    expect(priorityScore({ ...base, dueAt: new Date("2026-12-01T12:00:00Z") }, NOW, NY).factors.urgency).toBe(1);
    const undated = priorityScore({ ...base, dueAt: null }, NOW, NY);
    expect(undated.factors.urgency).toBe(0);
    expect(undated.factors.effort).toBe(0);
    expect(undated.daysUntilDue).toBeNull();
  });

  it("caps factors at 1 and treats at/above target as no gap", () => {
    const r = priorityScore({ ...base, shareOfFinal: 60, currentPercent: 95, estimatedHours: 40 }, NOW, NY);
    expect(r.factors.gradeWeight).toBe(1);
    expect(r.factors.targetGap).toBe(0);
    expect(r.factors.effort).toBe(1);
  });

  it("accepts weight overrides", () => {
    const urgencyOnly = { urgency: 1, gradeWeight: 0, targetGap: 0, effort: 0 };
    expect(priorityScore(base, NOW, NY, urgencyOnly).score).toBeCloseTo(0.5, 9);
    expect(Object.values(PRIORITY_WEIGHTS).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
  });
});

describe("priorityReasons", () => {
  it("explains the ranking", () => {
    expect(priorityReasons(base, NOW, NY)).toEqual([
      "Due tomorrow",
      "10% of final grade",
      "2.0 pts below target",
      "~3h of work",
    ]);
  });

  it("handles small shares, above target and no grades", () => {
    expect(priorityReasons({ ...base, shareOfFinal: 0.4, currentPercent: 90, estimatedHours: 0.5 }, NOW, NY)).toEqual([
      "Due tomorrow",
      "<1% of final grade",
      "3.0 pts above target",
    ]);
    expect(priorityReasons({ ...base, currentPercent: null, dueAt: null, shareOfFinal: 0 }, NOW, NY)).toEqual([
      "no grades yet",
      "~3h of work",
    ]);
  });
});

describe("weekLoad", () => {
  it("flags busy weeks by hours or exam count", () => {
    expect(isExamTitle("Final Exam")).toBe(true);
    expect(isExamTitle("Midterm 2")).toBe(true);
    expect(isExamTitle("Finalize outline")).toBe(false);

    expect(
      weekLoad([
        { title: "PA8", estimatedHours: 10 },
        { title: "HW", estimatedHours: 7.5 },
      ]),
    ).toEqual({
      hours: 17.5,
      exams: 0,
      busy: false,
    });
    expect(
      weekLoad([
        { title: "PA8", estimatedHours: 10 },
        { title: "Essay", estimatedHours: 8 },
      ]).busy,
    ).toBe(true);
    expect(weekLoad([{ title: "Exam 3", estimatedHours: 6 }]).busy).toBe(false); // one exam isn't enough
    expect(
      weekLoad([
        { title: "Exam 3", estimatedHours: null },
        { title: "Final Exam", estimatedHours: null },
      ]),
    ).toEqual({
      // no estimate: typical hours by kind (midterm-style exam 5 h, final 8 h)
      hours: 13,
      exams: 2,
      busy: true,
    });
  });
});
