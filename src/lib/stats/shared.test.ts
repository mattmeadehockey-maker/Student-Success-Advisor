import { describe, expect, it } from "vitest";
import {
  allInsightItems,
  allScoredItems,
  insightItems,
  mean,
  median,
  scoredItems,
  semesterStart,
  stdev,
  weekOfSemester,
} from "./shared";
import {
  buildEmptySemester,
  buildSemester,
  buildSingleCourseSemester,
  FIXTURE_START,
  FIXTURE_TIME_ZONE,
} from "./test-fixtures";

const ctx = { timeZone: FIXTURE_TIME_ZONE, semesterStart: FIXTURE_START };
const byCode = (code: string) => buildSemester().find((c) => c.code === code)!;

describe("weekOfSemester", () => {
  it("counts the week the semester starts in as week 1", () => {
    expect(weekOfSemester("2026-08-31", "2026-08-31")).toBe(1);
    expect(weekOfSemester("2026-09-06", "2026-08-31")).toBe(1);
    expect(weekOfSemester("2026-09-07", "2026-08-31")).toBe(2);
  });

  it("counts weeks from the Monday of the start week, even when the semester starts midweek", () => {
    expect(weekOfSemester("2026-09-03", "2026-09-02")).toBe(1);
    expect(weekOfSemester("2026-09-07", "2026-09-02")).toBe(2);
  });

  it("gives 0 or less for a day before the semester", () => {
    expect(weekOfSemester("2026-08-28", "2026-08-31")).toBe(0);
  });
});

describe("semesterStart", () => {
  it("is the earliest course start", () => {
    expect(semesterStart([{ termStartDate: "2026-09-08" }, { termStartDate: "2026-08-31" }])).toBe("2026-08-31");
  });
  it("is null with no courses", () => {
    expect(semesterStart([])).toBeNull();
  });
});

describe("scoredItems", () => {
  it("leaves out excused work, ungraded work and the quiz the course drops", () => {
    const titles = scoredItems(byCode("ECON 101"), ctx).map((s) => s.title);
    expect(titles).not.toContain("Homework 0"); // excused
    expect(titles).not.toContain("Final Exam"); // not graded yet
    expect(titles).not.toContain("Quiz 5"); // not graded yet
    expect(titles).not.toContain("Quiz 2"); // 61%, the lowest of the quizzes, dropped
    expect(titles).toContain("Quiz 1");
    expect(titles).toContain("Midterm Exam");
  });

  it("computes each percent as points earned over points possible", () => {
    const midterm = scoredItems(byCode("ECON 101"), ctx).find((s) => s.title === "Midterm Exam")!;
    expect(midterm.earned).toBeCloseTo(168);
    expect(midterm.possible).toBe(200);
    expect(midterm.percent).toBeCloseTo(84);
  });

  it("counts a missing assignment with no score as 0", () => {
    const pitch = scoredItems(byCode("MKT 201"), ctx).find((s) => s.title === "Pitch")!;
    expect(pitch.percent).toBe(0);
  });

  it("flags extra credit and keeps work with no category as 'other'", () => {
    const fin = scoredItems(byCode("FIN 301"), ctx);
    expect(fin.find((s) => s.title === "Extra credit reading")?.isExtraCredit).toBe(true);
    const loose = fin.find((s) => s.title === "Syllabus acknowledgement")!;
    expect(loose.categoryName).toBe("Uncategorized");
    expect(loose.type).toBe("other");
  });

  it("types each score from its category name", () => {
    const mkt = scoredItems(byCode("MKT 201"), ctx);
    expect(mkt.find((s) => s.title === "Exam 1")?.type).toBe("exam");
    expect(mkt.find((s) => s.title === "Homework 1")?.type).toBe("homework");
    expect(mkt.find((s) => s.title === "Pitch")?.type).toBe("project");
  });

  it("gives the week of the semester the work was due", () => {
    const hw1 = scoredItems(byCode("ECON 101"), ctx).find((s) => s.title === "Homework 1")!;
    expect(hw1.week).toBe(2);
    expect(hw1.day).toBe("2026-09-10");
  });

  it("leaves the week empty when no semester start is known", () => {
    const first = scoredItems(byCode("ECON 101"), { ...ctx, semesterStart: null })[0];
    expect(first.week).toBeNull();
  });

  it("returns nothing for a course with no grades yet", () => {
    expect(scoredItems(byCode("NEW 101"), ctx)).toEqual([]);
  });

  it("is ordered by day", () => {
    const days = scoredItems(byCode("FIN 301"), ctx).map((s) => s.day!);
    expect(days).toEqual([...days].sort());
  });
});

describe("allScoredItems", () => {
  it("joins every course, and copes with one course or none", () => {
    const all = allScoredItems(buildSemester(), ctx);
    expect(new Set(all.map((s) => s.courseCode))).toEqual(new Set(["ECON 101", "MKT 201", "FIN 301", "SEM 100"]));
    expect(allScoredItems(buildSingleCourseSemester(), ctx).every((s) => s.courseCode === "ECON 101")).toBe(true);
    expect(allScoredItems(buildEmptySemester(), ctx)).toEqual([]);
  });
});

describe("mean, median and stdev", () => {
  it("handle empty and tiny lists", () => {
    expect(mean([])).toBeNull();
    expect(median([])).toBeNull();
    expect(stdev([])).toBeNull();
    expect(stdev([5])).toBeNull();
  });

  it("compute the usual values", () => {
    expect(mean([2, 4, 6])).toBe(4);
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(stdev([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.138, 3);
  });
});

describe("likely mistakes and placeholders", () => {
  it("flags a score far below the rest of its course, but still returns it from scoredItems", () => {
    const mkt = scoredItems(byCode("MKT 201"), ctx);
    const pitch = mkt.find((i) => i.title === "Pitch")!;
    expect(pitch.suspect).toBe(true);
    expect(mkt.filter((i) => i.suspect).map((i) => i.title)).toEqual(["Pitch"]);
  });

  it("leaves flagged scores out of insightItems", () => {
    const titles = insightItems(byCode("MKT 201"), ctx).map((i) => i.title);
    expect(titles).not.toContain("Pitch");
    expect(titles).toContain("Exam 1");
    expect(allInsightItems([byCode("MKT 201")], ctx).length).toBe(titles.length);
  });

  it("flags nothing when the scores are close together", () => {
    expect(scoredItems(byCode("ECON 101"), ctx).some((i) => i.suspect)).toBe(false);
  });
});
