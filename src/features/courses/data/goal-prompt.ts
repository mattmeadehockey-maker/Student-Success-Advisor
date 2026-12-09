import "server-only";
import { getCourseBundles } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { scaleFor } from "@/shared/db/mappers";
import { goalState } from "@/shared/grades";
import { listSemesters } from "@/shared/semesters/semesters";
import { loadFinalGrades } from "@/features/data/transcript/history";

export interface GoalPromptCourse {
  id: string;
  label: string;
  /** The stored letter that was never confirmed (an old default), or null. */
  current: string | null;
  /** The letters the student can pick, best first, plus Pass. */
  options: string[];
}

/**
 * Courses in the newest semester (the first, in the student's order, that has courses) whose goal the student has not
 * confirmed: no goal at all, or an old default nobody confirmed. Finished courses (a transcript grade) are not asked;
 * a Pass / Fail goal is asked like any other until it is confirmed.
 */
export async function getGoalPrompt(studentId: string): Promise<GoalPromptCourse[]> {
  const bundles = await getCourseBundles(studentId);
  const finals = loadFinalGrades(db, studentId);
  const newest = listSemesters(db, studentId).find((sem) => bundles.some((b) => b.semesterId === sem.id));
  const out: GoalPromptCourse[] = [];
  for (const b of bundles) {
    if (!newest || b.semesterId !== newest.id || finals.get(b.id)) continue;
    if (goalState(b.targetGrade, b.goalSetAt) === "chosen") continue;
    out.push({
      id: b.id,
      label: b.displayName?.trim() || b.code,
      current: b.targetGrade,
      options: [...scaleFor(b.scale, b.defaultScale).map((e) => e.letter), "Pass"],
    });
  }
  return out;
}
