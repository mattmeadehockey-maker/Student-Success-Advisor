import { describe, expect, it } from "vitest";
import { computeGpa, DEFAULT_SCALE_ROWS } from "@/shared/gpa";
import { currentGrade, letterFor } from "@/shared/grades";
import {
  gpaByWeek,
  gpaImpact,
  gpaImpactTakeaway,
  mergeRunningLines,
  runningGrades,
  runningTakeaway,
  semesterArc,
  type RunningLine,
  weekStartLabel,
} from "./trajectory";
import { at, buildEmptySemester, buildSemester, FIXTURE_START, FIXTURE_TIME_ZONE } from "@/shared/stats/test-fixtures";
import { DEFAULT_GRADE_SCALE } from "@/shared/config";

const ctx = { timeZone: FIXTURE_TIME_ZONE, semesterStart: FIXTURE_START };
const now = at(10, 1);
const courses = buildSemester();
const byCode = (code: string) => courses.find((c) => c.code === code)!;

describe("runningGrades", () => {
  const lines = runningGrades(courses, now);
  const line = (code: string) => lines.find((l) => l.code === code)!;

  it("gives each course the grade engine's own history, oldest first", () => {
    const econ = line("ECON 101");
    expect(econ.points).toHaveLength(7); // one point per posting day, weeks 2 to 8
    expect(econ.points.map((p) => p.t)).toEqual([...econ.points.map((p) => p.t)].sort((a, b) => a - b));
    expect(econ.points[econ.points.length - 1].percent).toBeCloseTo(currentGrade(byCode("ECON 101").input).percent!);
  });

  it("has no line for a course with nothing graded", () => {
    expect(line("NEW 101").points).toEqual([]);
  });

  it("never plots a point after now", () => {
    for (const l of lines) for (const p of l.points) expect(p.t).toBeLessThanOrEqual(now.getTime());
  });

  it("merges every course into rows keyed by course id", () => {
    const rows = mergeRunningLines(lines);
    expect(rows.map((r) => r.t)).toEqual([...rows.map((r) => r.t)].sort((a, b) => a - b));
    expect(rows.some((r) => "econ" in r && "fin" in r)).toBe(true);
    expect(rows.every((r) => !("new" in r))).toBe(true);
  });

  it("names the course that moved the most", () => {
    expect(runningTakeaway(lines)).toMatch(
      /^[A-Z]+ \d+ has moved the most: (up|down) \d+\.\d pts since its first graded work\.$/,
    );
  });

  it("says so when nothing has moved, and says nothing without two points", () => {
    const flat: RunningLine[] = [
      {
        courseId: "a",
        code: "A 1",
        name: "A",
        color: "#000",
        points: [
          { t: 1, percent: 90 },
          { t: 2, percent: 90.4 },
        ],
      },
    ];
    expect(runningTakeaway(flat)).toBe("Your grades have held steady since your first graded work.");
    expect(runningTakeaway([{ ...flat[0], points: [{ t: 1, percent: 90 }] }])).toBeNull();
    expect(runningTakeaway([])).toBeNull();
  });
});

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

describe("gpaByWeek", () => {
  const trajectory = gpaByWeek(courses, DEFAULT_SCALE_ROWS, ctx, now);

  it("gives one GPA per week from the first grade to now, oldest first", () => {
    const weeks = trajectory.points.map((p) => p.week);
    expect(weeks[0]).toBe(2); // week 1 has only an item with no weight, so no course has a grade yet
    expect(weeks[weeks.length - 1]).toBe(10);
    expect(weeks).toEqual([...weeks].sort((a, b) => a - b));
    for (const p of trajectory.points) {
      expect(p.gpa).toBeGreaterThanOrEqual(0);
      expect(p.gpa).toBeLessThanOrEqual(4);
    }
  });

  it("ends on the same GPA the Dashboard would show today", () => {
    const expected = computeGpa(
      courses.map((c) => ({
        id: c.id,
        code: c.code,
        targetGrade: c.targetGrade,
        gradedCredits: c.gradedCredits,
        letter: letterFor(currentGrade(c.input).percent, c.input.scale ?? [...DEFAULT_GRADE_SCALE]),
      })),
      DEFAULT_SCALE_ROWS,
    );
    expect(trajectory.points[trajectory.points.length - 1].gpa).toBe(expected.gpa);
    expect(trajectory.credits).toBe(expected.credits);
  });

  it("never starts before week 1, even when grades were posted before the semester began", () => {
    const late = { ...ctx, semesterStart: "2026-09-14" }; // two weeks after the first grades
    const early = gpaByWeek(courses, DEFAULT_SCALE_ROWS, late, now);
    expect(early.points[0].week).toBe(1);
    const arc = semesterArc(courses, [], late);
    expect(arc.weeks[0].week).toBe(1);
  });

  it("is empty when no course counts toward GPA", () => {
    const seminarOnly = gpaByWeek([byCode("SEM 100")], DEFAULT_SCALE_ROWS, ctx, now);
    expect(seminarOnly).toEqual({ points: [], credits: 0 });
    expect(gpaByWeek([byCode("NEW 101")], DEFAULT_SCALE_ROWS, ctx, now).points).toEqual([]);
    expect(gpaByWeek([], DEFAULT_SCALE_ROWS, ctx, now).points).toEqual([]);
    expect(gpaByWeek(courses, DEFAULT_SCALE_ROWS, { ...ctx, semesterStart: null }, now).points).toEqual([]);
  });

  it("names the course that moved the semester GPA the most", () => {
    const impact = gpaImpact(courses, DEFAULT_SCALE_ROWS, now);
    expect(impact).not.toBeNull();
    const mkt = byCode("MKT 201");
    expect(impact!.courseId).toBe(mkt.id);
    expect(impact!.to.percent).toBeLessThan(impact!.from.percent);
    expect(impact!.gpaEffect).toBeLessThan(0);
  });

  it("has nothing to say with no graded work or too few scores", () => {
    expect(gpaImpact(buildEmptySemester(), DEFAULT_SCALE_ROWS, now)).toBeNull();
    expect(gpaImpact([byCode("SEM 100")], DEFAULT_SCALE_ROWS, now)).toBeNull();
  });
});

describe("gpaImpactTakeaway", () => {
  const base = {
    courseId: "c1",
    name: "Security Valuation",
    from: { percent: 100, letter: "A" },
    to: { percent: 87.2, letter: "B+" },
    gpaEffect: -0.19,
  };
  it("says what the course did and what it did to the semester GPA", () => {
    expect(gpaImpactTakeaway(base)).toBe(
      "Security Valuation fell from 100% to 87.2% (A to B+), which lowered your semester GPA by about 0.19.",
    );
    expect(
      gpaImpactTakeaway({
        ...base,
        from: { percent: 80, letter: "B-" },
        to: { percent: 93, letter: "A" },
        gpaEffect: 0.12,
      }),
    ).toBe("Security Valuation rose from 80% to 93% (B- to A), which raised your semester GPA by about 0.12.");
  });
  it("says so when the letter did not change the GPA", () => {
    expect(
      gpaImpactTakeaway({
        ...base,
        from: { percent: 91, letter: "A-" },
        to: { percent: 94, letter: "A-" },
        gpaEffect: 0,
      }),
    ).toBe("Security Valuation rose from 91% to 94%, but it did not change your semester GPA.");
  });
  it("is null with nothing to report", () => {
    expect(gpaImpactTakeaway(null)).toBeNull();
  });
});
