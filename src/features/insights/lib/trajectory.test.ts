import { describe, expect, it } from "vitest";
import { semesterArc, weekStartLabel } from "./trajectory";
import { buildEmptySemester, buildSemester, FIXTURE_START, FIXTURE_TIME_ZONE } from "@/shared/stats/test-fixtures";

const ctx = { timeZone: FIXTURE_TIME_ZONE, semesterStart: FIXTURE_START };
const courses = buildSemester();

describe("semesterArc", () => {
  const arc = semesterArc(courses, [], ctx);
  const week = (n: number) => arc.weeks.find((w) => w.week === n)!;

  it("covers every week from the first to the last, with its Monday", () => {
    expect(arc.weeks[0].week).toBe(1);
    expect(arc.weeks[arc.weeks.length - 1].week).toBe(15);
    expect(arc.weeks.map((w) => w.week)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
    expect(week(1).weekStart).toBe("2026-08-31");
    expect(week(3).weekStart).toBe("2026-09-14");
  });

  it("labels a week by its Monday, the same in every time zone", () => {
    expect(weekStartLabel(week(1))).toBe("Aug 31");
    expect(weekStartLabel(week(3))).toBe("Sep 14");
    expect(weekStartLabel({ weekStart: "2027-01-04" })).toBe("Jan 4");
  });

  it("averages the graded scores in each week and leaves out extra credit", () => {
    expect(week(1).avg).toBeCloseTo(100); // the syllabus acknowledgement
    expect(week(15).avg).toBeNull(); // both finals are still ahead
    expect(week(15).scores).toBe(0);
    // Week 7 has FIN problem set 6 (74) and ECON homework 6 (96), and the extra-credit reading, which doesn't count.
    expect(week(7).scores).toBeGreaterThanOrEqual(2);
    expect(week(7).avg!).toBeLessThan(100);
  });

  it("marks the Calendar's busy weeks: two exams in a week", () => {
    expect(week(8).exams).toBe(2); // ECON midterm and FIN midterm
    expect(week(8).busy).toBe(true);
    expect(week(15).busy).toBe(true);
    expect(week(2).busy).toBe(false);
  });

  it("adds exam dates from the key dates, as the Calendar does", () => {
    expect(week(3).busy).toBe(false);
    const withExams = semesterArc(courses, ["2026-09-14", "2026-09-16"], ctx);
    const w3 = withExams.weeks.find((w) => w.week === 3)!;
    expect(w3.exams).toBe(2);
    expect(w3.busy).toBe(true);
  });

  it("names the best and toughest weeks", () => {
    expect(arc.best?.week).toBe(1);
    expect(arc.worst!.avg!).toBeLessThanOrEqual(arc.best!.avg!);
    expect(arc.takeaway).toMatch(/^Your best week was week 1 \(100%\) and your toughest was week \d+ \(\d+%\)\.$/);
  });

  it("is empty without courses or a start date", () => {
    expect(semesterArc(buildEmptySemester(), [], ctx).weeks).toEqual([]);
    expect(semesterArc(courses, [], { ...ctx, semesterStart: null }).weeks).toEqual([]);
  });
});
