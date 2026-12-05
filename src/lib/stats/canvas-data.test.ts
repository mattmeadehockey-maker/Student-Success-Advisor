import { describe, expect, it } from "vitest";
import { difficultyTrend, realStrengths, submissionTiming, timingBucketOf } from "./canvas-data";
import { course, FIXTURE_START, FIXTURE_TIME_ZONE, type ItemSpec } from "./test-fixtures";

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
    expect(submissionTiming([few], ctx)).toMatchObject({ sample: 0, takeaway: null });
    const none = one("b", [{ percent: 90 }, { percent: 80 }, { percent: 70 }, { percent: 60 }]);
    const t = submissionTiming([none], ctx);
    expect(t.sample).toBe(0);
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

describe("realStrengths", () => {
  it("compares you with the class per course and sorts the strongest first", () => {
    const strong = one("aaa", [
      { percent: 95, classMeanPercent: 80 },
      { percent: 90, classMeanPercent: 78 },
      { percent: 100, classMeanPercent: 85 },
    ]);
    const weak = one("bbb", [
      { percent: 70, classMeanPercent: 85 },
      { percent: 75, classMeanPercent: 88 },
      { percent: 72, classMeanPercent: 84 },
    ]);
    const r = realStrengths([weak, strong], ctx);
    expect(r.courses.map((c) => c.code)).toEqual(["AAA", "BBB"]);
    expect(r.courses[0].diff).toBeCloseTo(95 - (80 + 78 + 85) / 3, 5);
    expect(r.courses[1].diff).toBeLessThan(0);
    expect(r.sample).toBe(6);
    expect(r.takeaway).toContain("AAA");
    expect(r.takeaway).toContain("BBB");
  });

  it("gives each assignment the class's spread as percents, with the score marked", () => {
    const c = one("a", [
      { percent: 90, classMeanPercent: 80, possible: 50 },
      { percent: 90, classMeanPercent: 80, possible: 50 },
      { percent: 90, classMeanPercent: 80, possible: 50 },
    ]);
    const item = realStrengths([c], ctx).courses[0].items[0];
    expect(item).toMatchObject({ you: 90, classMean: 80, classMedian: 80, classMax: 100 });
    expect(item.classMin).toBeCloseTo(50, 5);
  });

  it("needs 3 assignments with class statistics per course, and says which courses fell short", () => {
    const c = one("a", [{ percent: 90, classMeanPercent: 80 }, { percent: 90, classMeanPercent: 80 }, { percent: 90 }]);
    const r = realStrengths([c], ctx);
    expect(r).toMatchObject({ courses: [], sample: 0, takeaway: null });
    expect(r.tooFew).toEqual([{ code: "A", count: 2 }]);
  });

  it("calls a small gap in line with the class", () => {
    const c = one("a", [
      { percent: 81, classMeanPercent: 80 },
      { percent: 80, classMeanPercent: 80 },
      { percent: 82, classMeanPercent: 80 },
    ]);
    expect(realStrengths([c], ctx).takeaway).toMatch(/in line with the class/);
  });

  it("returns nothing when no course shares class statistics", () => {
    const c = one("a", [{ percent: 90 }, { percent: 90 }, { percent: 90 }]);
    expect(realStrengths([c], ctx)).toMatchObject({ courses: [], tooFew: [], sample: 0 });
  });
});

describe("difficultyTrend", () => {
  /** Three early and three late assignments. */
  function trend(early: [number, number], late: [number, number]) {
    const rows = [early, early, early, late, late, late].map(
      ([you, cls]): Omit<ItemSpec, "title" | "category" | "week"> => ({ percent: you, classMeanPercent: cls }),
    );
    // weeks 1-3 are the first half, 7-9 the second
    const c = course("a", "A", "#000000", {
      credits: 3,
      categories: [{ name: "Homework", weight: 100 }],
      items: rows.map((r, i) => ({ ...r, title: `T${i}`, category: "Homework", week: i < 3 ? i + 1 : i + 4 })),
    });
    return difficultyTrend([c], ctx);
  }

  it("splits the change into the class getting harder and you slipping", () => {
    // You: 90 -> 80 (-10). Class: 85 -> 80 (-5). So 5 points harder, 5 points slipped.
    const t = trend([90, 85], [80, 80])!;
    expect(t.rawChange).toBeCloseTo(-10, 5);
    expect(t.classChange).toBeCloseTo(-5, 5);
    expect(t.youChange).toBeCloseTo(-5, 5);
    expect(t.rawChange).toBeCloseTo(t.classChange + t.youChange, 9);
    expect(t.sample).toBe(6);
    expect(t.takeaway).toBe(
      "You and the class both slipped (the work likely got harder), and you were 5 points ahead of the class at first and are level with the class now.",
    );
    expect(t.firstHalf).toMatchObject({ avg: 90, classAvg: 85, count: 3 });
  });

  it("blames the work when the whole class dropped as much as you", () => {
    const t = trend([90, 90], [80, 80])!;
    expect(t.youChange).toBeCloseTo(0, 5);
    expect(t.takeaway).toBe(
      "You and the class both slipped (the work likely got harder), and you stayed level with the class.",
    );
  });

  it("says you pulled ahead when the class fell and you did not", () => {
    const t = trend([85, 85], [85, 75])!;
    expect(t.classChange).toBeCloseTo(-10, 5);
    expect(t.takeaway).toBe(
      "You held steady while the class did worse (the work likely got harder), and you were level with the class at first and are 10 points ahead of the class now.",
    );
  });

  it("says it barely moved when nothing changed", () => {
    const t = trend([85, 80], [85, 80])!;
    expect(t.takeaway).toBe(
      "You and the class both held steady, and you're about 5 points ahead of the class both times.",
    );
  });

  it("returns null without 3 assignments with class statistics on each side", () => {
    const c = course("a", "A", "#000000", {
      credits: 3,
      categories: [{ name: "Homework", weight: 100 }],
      items: [
        { title: "a", category: "Homework", percent: 90, week: 1, classMeanPercent: 80 },
        { title: "b", category: "Homework", percent: 90, week: 2, classMeanPercent: 80 },
        { title: "c", category: "Homework", percent: 90, week: 3, classMeanPercent: 80 },
        { title: "d", category: "Homework", percent: 90, week: 9 },
        { title: "e", category: "Homework", percent: 90, week: 10 },
        { title: "f", category: "Homework", percent: 90, week: 11 },
      ],
    });
    expect(difficultyTrend([c], ctx)).toBeNull();
    expect(difficultyTrend([], ctx)).toBeNull();
  });
});
