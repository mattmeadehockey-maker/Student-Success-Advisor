import { describe, expect, it } from "vitest";
import { lostItems, performanceByKind } from "./points-lost";
import {
  buildEmptySemester,
  buildSemester,
  course,
  FIXTURE_START,
  FIXTURE_TIME_ZONE,
} from "@/shared/stats/test-fixtures";

const ctx = { timeZone: FIXTURE_TIME_ZONE, semesterStart: FIXTURE_START };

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
