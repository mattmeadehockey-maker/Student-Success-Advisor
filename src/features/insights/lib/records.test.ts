import { describe, expect, it } from "vitest";
import { personalRecords } from "./records";
import {
  course,
  FIXTURE_START,
  FIXTURE_TIME_ZONE,
  buildEmptySemester,
  buildSemester,
  type ItemSpec,
} from "@/shared/stats/test-fixtures";

const ctx = { timeZone: FIXTURE_TIME_ZONE, semesterStart: FIXTURE_START };

function simple(id: string, percents: (number | null)[], extra?: Partial<ItemSpec>[]) {
  return course(id, id.toUpperCase(), "#000000", {
    credits: 3,
    categories: [{ name: "Homework", weight: 100 }],
    items: percents.map((percent, i): ItemSpec => ({
      title: `${id}-${i + 1}`,
      category: "Homework",
      percent,
      week: i + 1,
      ...extra?.[i],
    })),
  });
}

describe("personalRecords", () => {
  it("finds the best score, preferring the bigger assignment on a tie", () => {
    const c = course("a", "A", "#000", {
      credits: 3,
      categories: [{ name: "Homework", weight: 100 }],
      items: [
        { title: "Small", category: "Homework", percent: 100, week: 1, possible: 10 },
        { title: "Big", category: "Homework", percent: 100, week: 2, possible: 100 },
        { title: "Lower", category: "Homework", percent: 95, week: 3 },
      ],
    });
    expect(personalRecords([c], ctx).best).toMatchObject({ title: "Big", percent: 100, code: "A", possible: 100 });
  });

  it("ignores extra credit for every record", () => {
    const c = simple("a", [80, 85, 90], [{}, { category: "Homework", extraCredit: true, percent: 120 }, {}]);
    expect(personalRecords([c], ctx).best).toMatchObject({ percent: 90 });
  });

  it("finds the longest streak of 90%+ across courses, in date order", () => {
    const a = simple("a", [95, 92, 80, 91, 99, 93, 94]);
    const r = personalRecords([a], ctx);
    expect(r.streak).toMatchObject({ length: 4, ongoing: true, codes: ["A"] });
    // 80 breaks the first run (2), the last run (4) is longer and still going.
    const b = simple("b", [95, 92, 94, 80, 91, 99]);
    expect(personalRecords([b], ctx).streak).toMatchObject({ length: 3, ongoing: false });
  });

  it("counts a streak passing through two courses, and treats exactly 90 as strong", () => {
    const a = course("a", "A", "#000", {
      credits: 3,
      categories: [{ name: "Homework", weight: 100 }],
      items: [
        { title: "a1", category: "Homework", percent: 90, week: 1 },
        { title: "a2", category: "Homework", percent: 91, week: 3 },
      ],
    });
    const b = course("b", "B", "#000", {
      credits: 3,
      categories: [{ name: "Homework", weight: 100 }],
      items: [{ title: "b1", category: "Homework", percent: 95, week: 2 }],
    });
    expect(personalRecords([a, b], ctx).streak).toMatchObject({ length: 3, codes: ["A", "B"] });
  });

  it("has no streak without two strong scores in a row", () => {
    expect(personalRecords([simple("a", [95, 80, 95, 80, 95])], ctx).streak).toBeNull();
  });

  it("names the course whose second half beats its first half the most", () => {
    const up = simple("up", [70, 72, 74, 85, 88, 90]);
    const flat = simple("flat", [80, 80, 80, 80, 80, 80]);
    const down = simple("down", [90, 90, 90, 70, 70, 70]);
    const r = personalRecords([flat, down, up], ctx);
    expect(r.mostImproved).toMatchObject({ code: "UP", count: 6 });
    expect(r.mostImproved!.change).toBeCloseTo((85 + 88 + 90) / 3 - (70 + 72 + 74) / 3, 5);
    expect(r.courseComparisons).toBe(3);
    expect(r.takeaway).toContain("UP is your most improved course");
  });

  it("says nothing improved when every course is flat or down, but still compared them", () => {
    const r = personalRecords([simple("down", [90, 90, 90, 70, 70, 70])], ctx);
    expect(r.mostImproved).toBeNull();
    expect(r.courseComparisons).toBe(1);
  });

  it("needs 3 scores in each half before comparing a course", () => {
    const r = personalRecords([simple("a", [70, 72, 90, 95, 99])], ctx);
    expect(r.mostImproved).toBeNull();
    expect(r.courseComparisons).toBe(0);
  });

  it("works on the realistic semester and on an empty one", () => {
    const r = personalRecords(buildSemester(), ctx);
    expect(r.best).not.toBeNull();
    expect(r.sample).toBeGreaterThan(5);
    expect(personalRecords(buildEmptySemester(), ctx)).toMatchObject({
      best: null,
      streak: null,
      mostImproved: null,
      sample: 0,
      takeaway: null,
    });
    expect(personalRecords([], ctx).sample).toBe(0);
  });
});
