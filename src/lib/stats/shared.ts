/**
 * The rules every statistic shares, so no two of them disagree about what counts.
 *
 * - A score's percent is points earned / points possible.
 * - Excused work, work with no score yet, and work the course drops are left out.
 *   (Which items a course drops comes from the grade engine, never decided here.)
 * - A missing assignment with no score counts as 0, as it does in the grade engine.
 * - Weeks count from the semester's start date; week 1 is the Monday-to-Sunday week it starts in.
 */

import type { GpaCourse } from "@/lib/gpa";
import { currentGrade, DEFAULT_GRADE_SCALE, isUngraded, letterFor } from "@/lib/grades";
import { daysBetween, startOfWeek, ymdInTz } from "@/lib/dates";
import { assignmentTypeOf } from "./assignment-type";
import type { ScoredItem, StatsCourse } from "./types";

/** Week of the semester for a day: 1 for the week `start` falls in, 2 for the next, 0 or less before it. */
export function weekOfSemester(day: string, start: string): number {
  return daysBetween(startOfWeek(start), startOfWeek(day)) / 7 + 1;
}

/** The earliest start date among a group of courses, or null for none. */
export function semesterStart(courses: readonly { termStartDate: string }[]): string | null {
  const dates = courses.map((c) => c.termStartDate).sort();
  return dates[0] ?? null;
}

export interface ScoredItemContext {
  timeZone: string;
  /** "YYYY-MM-DD" the semester's weeks count from; null leaves `week` empty. */
  semesterStart: string | null;
}

/** Every score in one course that statistics may use, oldest first. */
export function scoredItems(course: StatsCourse, ctx: ScoredItemContext): ScoredItem[] {
  const dropped = new Set(currentGrade(course.input).categories.flatMap((c) => c.droppedItemIds));
  const gradeItems = new Map(course.input.items.map((i) => [i.id, i]));
  const out: ScoredItem[] = [];
  for (const item of course.items) {
    const gradeItem = gradeItems.get(item.id);
    if (!gradeItem) continue;
    if (item.status === "excused") continue;
    if (isUngraded(gradeItem)) continue;
    if (dropped.has(item.id)) continue;
    if (item.pointsPossible <= 0) continue;
    const earned = item.score ?? 0; // a missing assignment with no score
    const when = item.dueAt ?? item.gradedAt;
    const day = when ? ymdInTz(when, ctx.timeZone) : null;
    out.push({
      itemId: item.id,
      courseId: course.id,
      courseCode: course.code,
      title: item.title,
      categoryName: item.categoryName,
      type: assignmentTypeOf(item.categoryName),
      percent: (earned / item.pointsPossible) * 100,
      earned,
      possible: item.pointsPossible,
      isExtraCredit: item.isExtraCredit,
      suspect: false,
      dueAt: item.dueAt,
      gradedAt: item.gradedAt,
      day,
      week: day && ctx.semesterStart ? weekOfSemester(day, ctx.semesterStart) : null,
    });
  }
  markSuspect(out);
  return out.sort(
    (a, b) => (a.day ?? "9999-99-99").localeCompare(b.day ?? "9999-99-99") || a.title.localeCompare(b.title),
  );
}

/** A score this many points below the same course's other scores is probably a placeholder or a mistake. */
export const SUSPECT_DROP = 40;
/** Participation and attendance are graded on a different footing (often a placeholder zero), so a smaller drop counts. */
export const SUSPECT_DROP_PARTICIPATION = 25;
/** Fewer other scores than this and there is no "usual" to compare against. */
export const SUSPECT_MIN_OTHERS = 3;

/** Flags the scores that sit far below the rest of their course (the grade engine still counts them). */
function markSuspect(items: ScoredItem[]): void {
  const regular = items.filter((i) => !i.isExtraCredit);
  if (regular.length < SUSPECT_MIN_OTHERS + 1) return;
  const total = regular.reduce((s, i) => s + i.percent, 0);
  for (const item of regular) {
    const others = (total - item.percent) / (regular.length - 1);
    const drop = item.type === "participation" ? SUSPECT_DROP_PARTICIPATION : SUSPECT_DROP;
    if (item.percent <= others - drop) item.suspect = true;
  }
}

/** The scores insights may reason from: the same as `scoredItems`, minus the likely mistakes and placeholders. */
export function insightItems(course: StatsCourse, ctx: ScoredItemContext): ScoredItem[] {
  return scoredItems(course, ctx).filter((i) => !i.suspect);
}

/** Insight scores from several courses together. */
export function allInsightItems(courses: readonly StatsCourse[], ctx: ScoredItemContext): ScoredItem[] {
  return courses.flatMap((c) => insightItems(c, ctx));
}

/** Scores from several courses together. */
export function allScoredItems(courses: readonly StatsCourse[], ctx: ScoredItemContext): ScoredItem[] {
  return courses.flatMap((c) => scoredItems(c, ctx));
}

// ---------------------------------------------------------------------------
// Small math helpers (no grade rules in here, only arithmetic)

export function mean(values: readonly number[]): number | null {
  return values.length === 0 ? null : values.reduce((s, v) => s + v, 0) / values.length;
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Sample standard deviation; null with fewer than two values. */
export function stdev(values: readonly number[]): number | null {
  if (values.length < 2) return null;
  const m = mean(values)!;
  return Math.sqrt(values.reduce((s, v) => s + (v - m) ** 2, 0) / (values.length - 1));
}

/** A course as the GPA function reads it: its letter today, from the course's own scale. */
export function toGpaCourse(course: StatsCourse): GpaCourse {
  return {
    id: course.id,
    code: course.code,
    targetGrade: course.targetGrade,
    gradedCredits: course.gradedCredits,
    letter: letterFor(currentGrade(course.input).percent, course.input.scale ?? [...DEFAULT_GRADE_SCALE]),
  };
}
