/**
 * Hand checks of the "If every goal is met" GPA. Each expected number below is worked out on paper from the default
 * scale (A 4.0 at 93%, A- 3.67 at 90%, B+ 3.33 at 87%, B 3.0 at 83%, C 2.0 at 73%) and does not come from the code.
 * A second block runs the same courses through the Courses tab's calculation (`gpaSummary(...).atGoals`) and
 * records where the two differ, because the GPA tab and the Courses tab should never show different goal GPAs.
 */

import { describe, expect, it } from "vitest";
import { gpaSummary, DEFAULT_SCALE_ROWS, type FinalGrade, type GpaCourse } from "@/shared/gpa";
import { highestReachable, type CourseGradeInput, type GradeItem } from "@/shared/grades";
import { gpaRange, projectSemester, type RangeCourse } from "./gpa-range";

const item = (id: string, score: number | null): GradeItem => ({
  id,
  categoryId: "all",
  pointsPossible: 100,
  score,
  status: score === null ? "upcoming" : "graded",
  isExtraCredit: false,
});
const make = (scores: (number | null)[]): CourseGradeInput => ({
  mode: "weighted",
  categories: [{ id: "all", name: "Work", weight: 100, dropLowest: 0 }],
  items: scores.map((s, i) => item(`i${i}`, s)),
});

// 90 and 80 done, two items left: even 100 on both gives (90+80+100+100)/4 = 92.5 -> A- (3.67). Best possible A-.
const IN_PROGRESS = make([90, 80, null, null]);
// Everything graded at 90 and 80 -> 85 -> B (3.0) and nothing left to change it.
const ALL_GRADED = make([90, 80]);
// Nothing graded yet: no current grade.
const NOT_STARTED = make([null, null]);

const range = (
  code: string,
  input: CourseGradeInput,
  goal: string,
  credits: number | null,
  final: FinalGrade | null = null,
): RangeCourse => ({ code, input, gradedCredits: credits, targetGrade: goal, final });

const gpa = (c: RangeCourse[], before: { credits: number; qualityPoints: number } | null = null) =>
  gpaRange(projectSemester(c, DEFAULT_SCALE_ROWS), before)!.goal;

describe("If every goal is met, worked out by hand", () => {
  it("keeps a course whose own scale has no F row when its lowest score falls below the lowest cutoff", () => {
    // Scale stops at D- (60%); a 0 among the graded work puts the low case below it. That is a fail (0 points), not "no grade".
    const noF = {
      ...make([100, 0, null]),
      scale: [
        { letter: "A", minPercent: 93 },
        { letter: "A-", minPercent: 90 },
        { letter: "B", minPercent: 83 },
        { letter: "C", minPercent: 73 },
        { letter: "D-", minPercent: 60 },
      ],
    };
    const sem = projectSemester([range("OIM 1", noF, "A", 4)], DEFAULT_SCALE_ROWS);
    expect(sem.leftOut).toEqual([]);
    expect(sem.credits).toBe(4);
    // Low case: the last item scores the 0 it already has -> (100+0+0)/3 = 33% -> F, 0 points.
    expect(sem.points.low).toBe(0);
  });

  it("in-progress B+ goal (4 cr) with a finished A- course (3 cr): (3.33*4 + 3.67*3) / 7", () => {
    // 13.32 + 11.01 = 24.33 points over 7 credits = 3.4757 -> 3.48
    const c = [
      range("FIN 1", IN_PROGRESS, "B+", 4),
      range("ACC 1", ALL_GRADED, "A", 3, { grade: "A-", gradeType: "letter", credits: 3 }),
    ];
    expect(gpa(c)).toBe(3.48);
    // On top of 60 earlier credits at 3.0 (180 points): (180 + 24.33) / 67 = 3.0497 -> 3.05
    expect(gpa(c, { credits: 60, qualityPoints: 180 })).toBe(3.05);
  });

  it("leaves a Pass / Fail course out", () => {
    const base = [range("FIN 1", IN_PROGRESS, "B+", 4)];
    expect(gpa([...base, range("PE 1", IN_PROGRESS, "Pass", 1)])).toBe(gpa(base)); // 3.33
    expect(gpa(base)).toBe(3.33);
  });

  it("leaves a course with no credits out", () => {
    const base = [range("FIN 1", IN_PROGRESS, "B+", 4)];
    expect(gpa([...base, range("ART 1", IN_PROGRESS, "A", null)])).toBe(3.33);
  });

  it("counts a goal above the best still possible at the goal letter (A goal, A- best): 4.0, listed as out of reach", () => {
    const r = projectSemester([range("CHEM 201", IN_PROGRESS, "A", 4)], DEFAULT_SCALE_ROWS);
    expect(r.capped).toEqual([{ code: "CHEM 201", goal: "A", best: "A-" }]);
    expect(gpaRange(r)!.goal).toBe(4);
  });

  it("a finished course with every item graded still counts at its goal: A goal, B standing -> 4.0", () => {
    const r = projectSemester([range("ECO 1", ALL_GRADED, "A", 3)], DEFAULT_SCALE_ROWS);
    expect(r.capped).toEqual([{ code: "ECO 1", goal: "A", best: "B" }]);
    expect(gpaRange(r)!.goal).toBe(4);
  });

  it("with a final grade entered, counts that grade and those credits, not the goal", () => {
    // Goal A, but the transcript says B (3.0) for 3 credits.
    expect(gpa([range("ECO 1", ALL_GRADED, "A", 4, { grade: "B", gradeType: "letter", credits: 3 })])).toBe(3);
  });

  it("a pass/fail final grade leaves the course out", () => {
    const c = [
      range("FIN 1", IN_PROGRESS, "B+", 4),
      range("ECO 1", ALL_GRADED, "A", 3, { grade: "P", gradeType: "pass-fail", credits: 3 }),
    ];
    expect(gpa(c)).toBe(3.33);
  });

  it("an in-progress goal below the likely finish still counts at the goal (so goal can sit below likely)", () => {
    const r = gpaRange(projectSemester([range("FIN 1", IN_PROGRESS, "C", 4)], DEFAULT_SCALE_ROWS))!;
    expect(r.goal).toBe(2); // C = 2.0, exactly as typed
    expect(r.goal).toBeLessThan(r.likely);
  });

  it("a course with no grade yet is left out of every case, so it is also left out of the goal figure", () => {
    const r = projectSemester(
      [range("FIN 1", IN_PROGRESS, "B+", 4), range("NEW 1", NOT_STARTED, "A", 3)],
      DEFAULT_SCALE_ROWS,
    );
    expect(r.credits).toBe(4);
    expect(gpaRange(r)!.goal).toBe(3.33);
  });
});

// The same courses through the Courses tab's calculation.
const asGpaCourse = (c: RangeCourse, letter: string | null): GpaCourse => ({
  id: c.code ?? "x",
  code: c.code ?? "x",
  targetGrade: c.targetGrade,
  gradedCredits: c.gradedCredits,
  letter,
  bestLetter: highestReachable(c.input).letter,
});

describe("the GPA tab and the Courses tab agree on the goal GPA", () => {
  const coursesTab = (cs: GpaCourse[]) =>
    gpaSummary([{ id: "s", name: "Fall", courses: cs }], [], DEFAULT_SCALE_ROWS).atGoals.gpa;

  it("agree for in-progress courses, with and without a capped goal", () => {
    const a = range("FIN 1", IN_PROGRESS, "B+", 4);
    const b = range("CHEM 201", IN_PROGRESS, "A", 4);
    const done = range("ECO 1", ALL_GRADED, "A", 3);
    for (const set of [[a], [b], [a, b], [done], [a, done]]) {
      expect(coursesTab(set.map((c) => asGpaCourse(c, "B")))).toBe(gpa(set));
    }
  });

  it("agree when a course has no grade yet (it is left out of both)", () => {
    const set = [range("FIN 1", IN_PROGRESS, "B+", 4), range("NEW 1", NOT_STARTED, "A", 3)];
    const courses = set.map((c, i) => asGpaCourse(c, i === 0 ? "B" : null));
    // Both leave NEW 1 out: 3.33. (Before this was fixed the Courses tab counted it at its A goal: 3.62.)
    expect(gpa(set)).toBe(3.33);
    expect(coursesTab(courses)).toBe(3.33);
  });
});
