import { describe, expect, it } from "vitest";
import { scoreByMonth, submissionTiming, timingBucketOf } from "./canvas-data";
import { course, FIXTURE_START, FIXTURE_TIME_ZONE, type ItemSpec } from "@/shared/stats/test-fixtures";

const ctx = { timeZone: FIXTURE_TIME_ZONE, semesterStart: FIXTURE_START };

/** One course, one category, one item per spec (week = position). */
function one(id: string, specs: Omit<ItemSpec, "title" | "category" | "week">[], startWeek = 1) {
  return course(id, id.toUpperCase(), "#123456", {
    credits: 3,
    categories: [{ name: "Homework", weight: 100 }],
    items: specs.map((s, i) => ({ ...s, title: `Item ${i + 1}`, category: "Homework", week: startWeek + i })),
  });
}

describe("timingBucketOf", () => {
  it("puts the edges in the later bucket", () => {
    expect(timingBucketOf(-0.1)).toBe("late");
    expect(timingBucketOf(0)).toBe("last-minute");
    expect(timingBucketOf(1.9)).toBe("last-minute");
    expect(timingBucketOf(2)).toBe("same-day");
    expect(timingBucketOf(24)).toBe("few-days");
    expect(timingBucketOf(72)).toBe("early");
  });
});

describe("submissionTiming", () => {
  it("compares groups with enough work and says what it means", () => {
    const c = one("a", [
      { percent: 96, daysEarly: 4 },
      { percent: 94, daysEarly: 5 },
      { percent: 98, daysEarly: 3.5 },
      { percent: 80, daysEarly: 0.02 },
      { percent: 84, daysEarly: 0.05 },
      { percent: 82, daysEarly: 0.01 },
      { percent: 70, daysEarly: -1 },
    ]);
    const t = submissionTiming([c], ctx);
    const by = (id: string) => t.buckets.find((b) => b.id === id)!;
    expect(by("early")).toMatchObject({ count: 3, avg: 96 });
    expect(by("last-minute")).toMatchObject({ count: 3, avg: 82 });
    expect(by("late")).toMatchObject({ count: 1, avg: 70 });
    expect(t.sample).toBe(7);
    expect(t.takeaway).toContain("96%");
    expect(t.takeaway).toContain("82%");
    expect(t.takeaway).toContain("not proof");
  });

  it("says there is no difference when the groups match", () => {
    const c = one("a", [
      { percent: 90, daysEarly: 5 },
      { percent: 91, daysEarly: 4 },
      { percent: 89, daysEarly: 3.2 },
      { percent: 90, daysEarly: 0.02 },
      { percent: 91, daysEarly: 0.04 },
      { percent: 89, daysEarly: 0.01 },
    ]);
    expect(submissionTiming([c], ctx).takeaway).toMatch(/makes little difference/);
  });

  it("reports no sample when only one group has enough work, or nothing has a submission time", () => {
    const few = one("a", [
      { percent: 90, daysEarly: 5 },
      { percent: 91, daysEarly: 4 },
      { percent: 89, daysEarly: 3.2 },
      { percent: 80, daysEarly: 0.5 },
    ]);
    expect(submissionTiming([few], ctx)).toMatchObject({
      sample: 0,
      takeaway: null,
      coverage: { graded: 4, timed: 4, late: 0 },
      fallback: "All 4 timed items were handed in on time or early.",
    });
    const none = one("b", [{ percent: 90 }, { percent: 80 }, { percent: 70 }, { percent: 60 }]);
    const t = submissionTiming([none], ctx);
    expect(t.sample).toBe(0);
    expect(t.coverage).toEqual({ graded: 4, timed: 0, late: 0 });
    expect(t.fallback).toBeNull();
    expect(t.buckets.every((b) => b.count === 0 && b.avg === null)).toBe(true);
  });

  it("leaves out work with no deadline, an ungraded item and an excused one", () => {
    const c = one("a", [
      { percent: 90, daysEarly: 4 },
      { percent: null, daysEarly: 4 },
      { percent: 90, daysEarly: 4, status: "excused" },
    ]);
    expect(submissionTiming([c], ctx).buckets.reduce((s, b) => s + b.count, 0)).toBe(1);
  });
});

describe("scoreByMonth", () => {
  it("averages graded work by the month it was due, oldest first, without needing submission times", () => {
    const c = one("a", [{ percent: 90 }, { percent: 80 }, { percent: 70 }, { percent: 60 }], 1);
    const months = scoreByMonth([c], ctx);
    expect(months.length).toBeGreaterThan(0);
    expect(months.reduce((n, m) => n + m.count, 0)).toBe(4);
    expect([...months].sort((a, b) => a.month.localeCompare(b.month))).toEqual(months);
    expect(months[0].label).toMatch(/^[A-Z][a-z]{2} \d{4}$/);
  });
});
