/**
 * When Plan's saved snapshot is out of date, and when the Refresh button may be used. Pure, so it is tested.
 *
 * The plan is rebuilt: on the first visit of a new week; when sync changes a grade by 1 point or more, or adds a
 * grade worth 5% or more of the final grade; when a check-in is added or changed; when a syllabus is approved
 * (its category weights or exam dates change); and when a course is renamed (the saved sentences use its name).
 * Anything smaller leaves the saved plan alone.
 */

import { startOfWeek } from "@/lib/dates";
import { itemShareOfFinal } from "@/lib/grades";
import type { PlanInputs } from "./signals";

/** A grade changing by at least this many points rebuilds the plan. */
export const REGEN_GRADE_POINTS = 1;
/** A newly graded item worth at least this share of the final grade rebuilds it. */
export const REGEN_NEW_SHARE = 5;
/** The manual Refresh button can be used once in this long. */
export const REFRESH_MIN_MS = 60 * 60 * 1000;

export interface TriggerState {
  /** The Monday of the week the plan was built in. */
  week: string;
  /** The semester start the plan is about (a different semester is a different plan). */
  semester: string | null;
  /** Each graded item: its score in points and its share of the final grade (0 to 100). */
  grades: Record<string, { score: number; share: number }>;
  /** Check-ins, as "id:first day". */
  journal: string[];
  /** Category weights and exam dates, as one string per course. */
  syllabus: string[];
  /** The names courses are shown by, as "id:name". Missing on plans saved before display names existed (they are rebuilt once). */
  names?: string[];
}

export function triggerStateOf(i: PlanInputs): TriggerState {
  const grades: TriggerState["grades"] = {};
  for (const course of i.courses)
    for (const item of course.items)
      if (item.status === "graded" && item.score !== null)
        grades[item.id] = { score: item.score, share: itemShareOfFinal(course.input, item.id) };
  const exams = new Map<string, string[]>();
  for (const k of i.examKeyDates) exams.set(k.courseId, [...(exams.get(k.courseId) ?? []), `${k.title}@${k.date}`]);
  return {
    week: startOfWeek(i.today),
    semester: i.semesterStart,
    grades,
    names: i.courses.map((c) => `${c.id}:${c.code}`).sort(),
    journal: i.journal.map((e) => `${e.id}:${e.day}:${e.endDay ?? ""}:${e.tag}`).sort(),
    syllabus: i.courses
      .map(
        (c) =>
          `${c.id}|${c.weights
            .map((w) => `${w.name}=${w.weight}`)
            .sort()
            .join(",")}|${(exams.get(c.id) ?? []).sort().join(",")}`,
      )
      .sort(),
  };
}

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, n) => x === b[n]);

/** Whether the plan saved with state `saved` is out of date for the data now. */
export function needsRegeneration(saved: TriggerState | null, now: TriggerState): boolean {
  if (!saved) return true;
  if (saved.week !== now.week || saved.semester !== now.semester) return true;
  if (!same(saved.journal, now.journal) || !same(saved.syllabus, now.syllabus)) return true;
  // A plan saved before display names existed has no names, so it is rebuilt once to pick up any rename.
  if (!same(saved.names ?? [], now.names ?? [])) return true;
  for (const [id, g] of Object.entries(now.grades)) {
    const before = saved.grades[id];
    if (!before) {
      if (g.share >= REGEN_NEW_SHARE) return true;
    } else if (Math.abs(g.score - before.score) >= REGEN_GRADE_POINTS) return true;
  }
  // A grade that was removed or cleared is a change too.
  return Object.keys(saved.grades).some((id) => !(id in now.grades) && saved.grades[id].share >= REGEN_NEW_SHARE);
}

/** A short text for a state, so the page can tell whether it already tried to update for this one. */
export function stateKey(s: TriggerState): string {
  return JSON.stringify([
    s.week,
    s.semester,
    Object.entries(s.grades)
      .map(([id, g]) => `${id}:${g.score}`)
      .sort(),
    s.journal,
    s.syllabus,
    s.names ?? [],
  ]);
}

/** When the Refresh button may be used next, or null when it can be used now. `last` is when the plan was built. */
export function nextRefreshAt(last: Date | null, now: Date): Date | null {
  if (!last) return null;
  const at = new Date(last.getTime() + REFRESH_MIN_MS);
  return at.getTime() > now.getTime() ? at : null;
}
