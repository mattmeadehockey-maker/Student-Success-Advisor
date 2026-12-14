/**
 * The four questions on the empty chat screen, built from the student's own courses so the first tap is useful.
 * Pure.
 */

import { computeStanding } from "@/features/home/lib/standing";
import { honorsStatus, type HonorLevel } from "@/shared/gpa";
import { remainingItems } from "@/shared/grades";
import { ymdInTz } from "@/shared/lib/dates";
import type { StatsCourse } from "@/shared/stats/types";

export interface SuggestionInput {
  courses: readonly StatsCourse[];
  semesterStart: string | null;
  examKeyDates: readonly { courseId: string; title: string; date: string }[];
  cumulativeGpa: number | null;
  honors: readonly HonorLevel[];
  now: Date;
  timeZone: string;
  /** The student is covered by a school (or this is the demo): lead with the questions an advising office answers. */
  office?: boolean;
}

/** What students ask an advising office, first: requirements, class choice, add/drop, pass/fail. */
export const OFFICE_QUESTIONS = [
  "What do I still need to graduate?",
  "Which classes should I take next semester?",
  "What is the add/drop deadline?",
  "Can I take a class pass/fail?",
];

export function suggestQuestions(input: SuggestionInput): string[] {
  if (input.office) return [...OFFICE_QUESTIONS];
  const out: string[] = [];
  const rows = computeStanding(input.courses, { timeZone: input.timeZone, semesterStart: input.semesterStart }).rows;
  const today = ymdInTz(input.now, input.timeZone);

  // The course closest to its next letter that still has work left.
  const open = rows
    .filter((r) => r.nextLetter && r.gapToNext !== null && !r.passFail)
    .filter((r) => {
      const c = input.courses.find((x) => x.id === r.courseId);
      return c ? remainingItems(c.input).length > 0 : false;
    })
    .sort((a, b) => (a.gapToNext ?? Infinity) - (b.gapToNext ?? Infinity));
  const target = open[0];
  if (target) {
    const exam = input.examKeyDates
      .filter((k) => k.courseId === target.courseId && k.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    out.push(
      exam
        ? `What do I need on the ${target.code} ${exam.title} to get a ${target.nextLetter}?`
        : `What do I need on the rest of ${target.code} to get a ${target.nextLetter}?`,
    );
  } else {
    out.push("Which class should I focus on right now?");
  }

  out.push("What should I work on first this week?");

  const honors = honorsStatus(input.cumulativeGpa, input.honors);
  out.push(
    honors.next ? `Am I on track for ${honors.next.label.toLowerCase()}?` : "How is my GPA looking this semester?",
  );

  const moving = rows
    .filter((r) => r.momentum && r.momentum.kind !== "flat")
    .sort(
      (a, b) => Math.abs(b.momentum!.recent - b.momentum!.average) - Math.abs(a.momentum!.recent - a.momentum!.average),
    )[0];
  if (moving) {
    out.push(
      moving.momentum!.kind === "slipping"
        ? `Why has my ${moving.code} grade been slipping?`
        : `What's been going well in ${moving.code}?`,
    );
  } else {
    out.push(
      out[0] === "Which class should I focus on right now?"
        ? "Where am I losing the most points?"
        : "Which class should I focus on right now?",
    );
  }
  return out;
}

/** The four questions in the pop-up on a course page: all about that course. Falls back to the general ones. */
export function suggestCourseQuestions(input: SuggestionInput, courseId: string): string[] {
  const course = input.courses.find((c) => c.id === courseId);
  if (!course) return suggestQuestions(input);
  const row = computeStanding([course], { timeZone: input.timeZone, semesterStart: input.semesterStart }).rows[0];
  const today = ymdInTz(input.now, input.timeZone);
  const left = remainingItems(course.input).length > 0;
  const exam = input.examKeyDates
    .filter((k) => k.courseId === courseId && k.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const out: string[] = [];
  if (left && row?.nextLetter && !row.passFail)
    out.push(
      exam
        ? `What do I need on the ${exam.title} to get a ${row.nextLetter}?`
        : `What do I need on the rest of ${course.code} to get a ${row.nextLetter}?`,
    );
  else out.push(`Is my grade in ${course.code} safe?`);
  out.push(left ? `What's left in ${course.code}, and what's it worth?` : `How did ${course.code} turn out?`);
  out.push(exam ? `Make me a study plan for the ${exam.title}` : `How has ${course.code} been trending?`);
  out.push(left ? `What if I score 80% on everything left?` : `Where did I lose the most points in ${course.code}?`);
  return out;
}
