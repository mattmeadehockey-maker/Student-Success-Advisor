import { describe, expect, it } from "vitest";
import { scoresByWeekday, weekdayIndex } from "./weekday";
import {
  at,
  buildEmptySemester,
  course,
  FIXTURE_START,
  FIXTURE_TIME_ZONE,
  type ItemSpec,
} from "@/shared/stats/test-fixtures";

const ctx = { timeZone: FIXTURE_TIME_ZONE, semesterStart: FIXTURE_START };

describe("weekdayIndex", () => {
  it("numbers days from Monday in the student's time zone", () => {
    expect(weekdayIndex(at(1, 0), "America/New_York")).toBe(0);
    expect(weekdayIndex(at(1, 6), "America/New_York")).toBe(6);
    // 02:00 UTC Tuesday is still Monday evening in New York.
    expect(weekdayIndex(new Date("2026-09-01T02:00:00Z"), "America/New_York")).toBe(0);
  });
});

describe("scoresByWeekday", () => {
  const items = (day: number, scores: number[]): ItemSpec[] =>
    scores.map((percent, i) => ({ title: `D${day}-${i}`, category: "Homework", percent, week: i + 1, dueDay: day }));

  it("averages scores by the day the work was due and names the best and worst day", () => {
    const c = course("a", "A", "#000", {
      credits: 3,
      categories: [{ name: "Homework", weight: 100 }],
      items: [...items(1, [95, 90, 100]), ...items(4, [70, 80, 75]), ...items(2, [85, 85])],
    });
    const result = scoresByWeekday([c], ctx);
    expect(result.rows[1]).toMatchObject({ day: "Tuesday", count: 3, solid: true });
    expect(result.rows[1].avg).toBeCloseTo(95);
    expect(result.rows[2].solid).toBe(false); // two scores is too few
    expect(result.best?.day).toBe("Tuesday");
    expect(result.worst?.day).toBe("Friday");
    expect(result.takeaway).toBe("You score best on work due Tuesday (95%) and lowest on Friday (75%).");
  });

  it("says nothing with fewer than two solid days", () => {
    const c = course("a", "A", "#000", {
      credits: 3,
      categories: [{ name: "Homework", weight: 100 }],
      items: items(1, [95, 90, 100]),
    });
    expect(scoresByWeekday([c], ctx)).toMatchObject({ best: null, sample: 0, takeaway: null });
    expect(scoresByWeekday(buildEmptySemester(), ctx).takeaway).toBeNull();
  });

  it("calls a small gap no pattern", () => {
    const c = course("a", "A", "#000", {
      credits: 3,
      categories: [{ name: "Homework", weight: 100 }],
      items: [...items(0, [80, 80, 81]), ...items(3, [81, 80, 80])],
    });
    expect(scoresByWeekday([c], ctx).takeaway).toBe("Your scores barely change with the day work is due.");
  });
});
