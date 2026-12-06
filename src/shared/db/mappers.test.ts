import { describe, expect, it } from "vitest";
import { currentGrade, requiredAverage } from "@/shared/grades";
import { EMPTY_CATEGORY_ITEM, scaleFor, toGradeInput, type CourseBundle } from "./mappers";

const cat = (id: string, name: string, weight: number, position: number) => ({
  id,
  courseId: "c",
  name,
  weight,
  dropLowest: 0,
  position,
  notes: null,
});
const asg = (id: string, categoryId: string, score: number | null, points: number) => ({
  id,
  courseId: "c",
  categoryId,
  title: id,
  dueAt: null,
  pointsPossible: points,
  score,
  status: score === null ? "upcoming" : "graded",
  isExtraCredit: false,
  neverDrop: false,
});

/** A course like OIM 2000: assignments and exam 1 are graded; exam 2 and participation have nothing entered. */
function bundle(extra: unknown[] = []): CourseBundle {
  return {
    gradingMode: "weighted",
    scale: [],
    categories: [
      cat("hw", "Assignments", 15, 0),
      cat("e1", "Exam 1", 30, 1),
      cat("e2", "Exam 2", 30, 2),
      cat("pp", "Participation", 25, 3),
    ],
    assignments: [asg("a1", "hw", 10, 10), asg("x1", "e1", 33, 35), ...extra],
    gradeRules: [],
  } as unknown as CourseBundle;
}

describe("toGradeInput", () => {
  it("stands in for a weighted category with weight but no work", () => {
    const input = toGradeInput(bundle());
    const ids = input.items.map((i) => i.id);
    expect(ids).toContain(`${EMPTY_CATEGORY_ITEM}e2`);
    expect(ids).toContain(`${EMPTY_CATEGORY_ITEM}pp`);
    expect(ids).not.toContain(`${EMPTY_CATEGORY_ITEM}hw`);
  });

  it("never calls a grade locked in while categories are still empty", () => {
    const input = toGradeInput(bundle());
    expect(currentGrade(input).percent).toBeGreaterThan(90); // graded work only
    const r = requiredAverage(input, 94);
    expect(r.status).toBe("achievable");
    expect(r.remainingItemIds).toHaveLength(2);
    expect(r.floorPercent).toBeLessThan(50); // 55% of the grade is still open
  });

  it("stops standing in once the category has work", () => {
    const input = toGradeInput(bundle([asg("fx", "e2", null, 100), asg("pp1", "pp", null, 90)]));
    expect(input.items.some((i) => i.id.startsWith(EMPTY_CATEGORY_ITEM))).toBe(false);
  });
});

describe("scaleFor with a student's own scale", () => {
  const mine = [
    { letter: "A", minPercent: 90 },
    { letter: "F", minPercent: 0 },
  ];
  it("uses it when the course has no cutoffs of its own, and ignores it otherwise", () => {
    expect(scaleFor([], mine)).toEqual(mine);
    expect(scaleFor([])).toHaveLength(12); // the app default
    const own = [{ id: "1", courseId: "c", letter: "A", minPercent: 93 }] as Parameters<typeof scaleFor>[0];
    expect(scaleFor(own, mine)).toEqual([{ letter: "A", minPercent: 93 }]);
  });
});
