/**
 * A realistic made-up semester for the statistics tests: five courses, plus the awkward cases a real
 * student runs into (no grades yet, a single course, work with no category, a category with no work,
 * extra credit, an excused item, a dropped quiz, a missing assignment). Used by tests only.
 */

import { EMPTY_CATEGORY_ITEM } from "@/shared/db/mappers";
import type { GradeCategory } from "@/shared/grades";
import type { StatsCourse, StatsItem } from "./types";
import { DEFAULT_GRADE_SCALE } from "@/shared/config";

export const FIXTURE_TIME_ZONE = "America/New_York";
/** A Monday. */
export const FIXTURE_START = "2026-08-31";

/** Noon UTC on the given day of the semester (week 1 = the start week; day 0 = Monday). */
export function at(week: number, dayOfWeek = 0): Date {
  const start = new Date(`${FIXTURE_START}T12:00:00Z`);
  return new Date(start.getTime() + ((week - 1) * 7 + dayOfWeek) * 86_400_000);
}

export interface ItemSpec {
  title: string;
  category: string | null;
  /** The score as a percent of the points possible; null = not graded yet. */
  percent: number | null;
  week: number;
  /** Day of the week it is due, 0 = Monday; Thursday when left out. */
  dueDay?: number;
  possible?: number;
  status?: StatsItem["status"];
  extraCredit?: boolean;
  /** Days before the deadline it was handed in (negative = late); leave out for no submission time. */
  daysEarly?: number;
  /** The class's average on it, as a percent of the points possible; the rest of the stats are spread around it. */
  classMeanPercent?: number;
  /** Seconds late and the penalty Canvas took off, in points. */
  secondsLate?: number;
  pointsDeducted?: number;
}

export function course(
  id: string,
  code: string,
  color: string,
  options: {
    credits: number | null;
    target?: string;
    categories: { name: string; weight: number; dropLowest?: number }[];
    items: ItemSpec[];
    /** The weight Canvas last reported, by category name. */
    canvasWeights?: Record<string, number>;
  },
): StatsCourse {
  const categories: GradeCategory[] = options.categories.map((c, i) => ({
    id: `${id}-cat${i}`,
    name: c.name,
    weight: c.weight,
    dropLowest: c.dropLowest ?? 0,
  }));
  const categoryId = (name: string | null) => (name === null ? null : categories.find((c) => c.name === name)!.id);
  const items: StatsItem[] = options.items.map((spec, i) => {
    const possible = spec.possible ?? 100;
    const graded = spec.percent !== null;
    return {
      id: `${id}-a${i}`,
      title: spec.title,
      categoryId: categoryId(spec.category),
      categoryName: spec.category ?? "Uncategorized",
      pointsPossible: possible,
      score: graded ? (spec.percent! / 100) * possible : null,
      status: spec.status ?? (graded ? "graded" : "upcoming"),
      isExtraCredit: spec.extraCredit ?? false,
      dueAt: at(spec.week, spec.dueDay ?? 3),
      gradedAt: graded ? at(spec.week, 4) : null,
      estimatedHours: null,
      submittedAt:
        spec.daysEarly !== undefined ? new Date(at(spec.week, 3).getTime() - spec.daysEarly * 86_400_000) : null,
      secondsLate: spec.secondsLate ?? (spec.daysEarly !== undefined ? Math.max(0, -spec.daysEarly * 86_400) : null),
      pointsDeducted: spec.pointsDeducted ?? null,
      classStats:
        spec.classMeanPercent !== undefined
          ? {
              min: (Math.max(spec.classMeanPercent - 30, 0) / 100) * possible,
              q1: (Math.max(spec.classMeanPercent - 10, 0) / 100) * possible,
              median: (spec.classMeanPercent / 100) * possible,
              q3: (Math.min(spec.classMeanPercent + 8, 100) / 100) * possible,
              max: possible,
              mean: (spec.classMeanPercent / 100) * possible,
            }
          : null,
    };
  });
  return {
    id,
    code,
    name: code,
    color,
    gradedCredits: options.credits,
    targetGrade: options.target ?? "A",
    passingPercent: null,
    termStartDate: FIXTURE_START,
    weights: categories.map((c) => ({
      id: c.id,
      name: c.name,
      weight: c.weight,
      canvasWeight: options.canvasWeights?.[c.name] ?? null,
    })),
    input: {
      mode: "weighted",
      scale: [...DEFAULT_GRADE_SCALE],
      categories,
      items: [
        ...items.map((i) => ({
          id: i.id,
          categoryId: i.categoryId,
          pointsPossible: i.pointsPossible,
          score: i.score,
          status: i.status,
          isExtraCredit: i.isExtraCredit,
        })),
        // As in the app: a weighted category with weight but no work stands in as one ungraded item.
        ...categories
          .filter((c) => c.weight > 0 && !items.some((i) => i.categoryId === c.id))
          .map((c) => ({
            id: `${EMPTY_CATEGORY_ITEM}${c.id}`,
            categoryId: c.id,
            pointsPossible: 100,
            score: null,
            status: "upcoming" as const,
            isExtraCredit: false,
          })),
      ],
    },
    items,
  };
}

const quizzes = (percents: (number | null)[], startWeek = 2): ItemSpec[] =>
  percents.map((percent, i) => ({ title: `Quiz ${i + 1}`, category: "Quizzes", percent, week: startWeek + i * 2 }));

const homework = (percents: (number | null)[], startWeek = 2): ItemSpec[] =>
  percents.map((percent, i) => ({ title: `Homework ${i + 1}`, category: "Homework", percent, week: startWeek + i }));

/** Five courses, midway through the semester. */
export function buildSemester(): StatsCourse[] {
  return [
    // Steady strong student, one dropped quiz, one excused item.
    course("econ", "ECON 101", "#2563eb", {
      credits: 3,
      categories: [
        { name: "Homework", weight: 20 },
        { name: "Quizzes", weight: 20, dropLowest: 1 },
        { name: "Midterm Exam", weight: 25 },
        { name: "Final Exam", weight: 30 },
        { name: "Participation", weight: 5 },
      ],
      items: [
        ...homework([95, 92, 98, 90, 94, 96, null, null]),
        ...quizzes([88, 61, 92, 90, null]),
        { title: "Midterm Exam", category: "Midterm Exam", percent: 84, week: 8, possible: 200 },
        { title: "Final Exam", category: "Final Exam", percent: null, week: 15, possible: 200 },
        { title: "Homework 0", category: "Homework", percent: null, week: 1, status: "excused" },
      ],
    }),
    // Up-and-down: exams far below homework, a missing assignment.
    course("mkt", "MKT 201", "#16a34a", {
      credits: 4,
      categories: [
        { name: "Homework Assignments", weight: 30 },
        { name: "Exams", weight: 50 },
        { name: "Group Project", weight: 20 },
      ],
      items: [
        ...homework([100, 98, 95, 100, 97, 99], 2).map((h) => ({ ...h, category: "Homework Assignments" })),
        { title: "Exam 1", category: "Exams", percent: 71, week: 6, possible: 100 },
        { title: "Exam 2", category: "Exams", percent: 76, week: 11, possible: 100 },
        { title: "Exam 3", category: "Exams", percent: null, week: 14, possible: 100 },
        { title: "Pitch", category: "Group Project", percent: 0, week: 9, status: "missing" },
        { title: "Final Presentation", category: "Group Project", percent: null, week: 13 },
      ],
    }),
    // Slipping: scores fall, plus extra credit and an uncategorized item.
    course("fin", "FIN 301", "#d97706", {
      credits: 3,
      categories: [
        { name: "Problem Sets", weight: 40 },
        { name: "Midterm", weight: 30 },
        { name: "Final", weight: 30 },
      ],
      items: [
        ...[96, 92, 88, 84, 79, 74].map((percent, i) => ({
          title: `Problem Set ${i + 1}`,
          category: "Problem Sets",
          percent,
          week: 2 + i,
        })),
        { title: "Midterm", category: "Midterm", percent: 80, week: 8 },
        { title: "Final", category: "Final", percent: null, week: 15 },
        {
          title: "Extra credit reading",
          category: "Problem Sets",
          percent: 10,
          week: 7,
          possible: 10,
          extraCredit: true,
        },
        { title: "Syllabus acknowledgement", category: null, percent: 100, week: 1, possible: 5 },
      ],
    }),
    // Pass / fail course with no credits set.
    course("seminar", "SEM 100", "#7c3aed", {
      credits: null,
      target: "Pass",
      categories: [
        { name: "Participation", weight: 50 },
        { name: "Reflection Papers", weight: 50 },
      ],
      items: [
        { title: "Reflection 1", category: "Reflection Papers", percent: 90, week: 4 },
        { title: "Reflection 2", category: "Reflection Papers", percent: 85, week: 9 },
      ],
    }),
    // Nothing graded yet; one category has weight but no work.
    course("new", "NEW 101", "#db2777", {
      credits: 3,
      categories: [
        { name: "Homework", weight: 60 },
        { name: "Exams", weight: 40 },
      ],
      items: homework([null, null, null], 5),
    }),
  ];
}

/** A semester with a single course. */
export function buildSingleCourseSemester(): StatsCourse[] {
  return [buildSemester()[0]];
}

/** A semester with no courses at all. */
export function buildEmptySemester(): StatsCourse[] {
  return [];
}
