import "server-only";
import { getCourseBundles } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { scaleFor } from "@/shared/db/mappers";
import { goalState, isPassTarget } from "@/shared/grades";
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
 * Courses whose goal the student has not chosen yet: no goal at all, or an old default nobody confirmed. Finished
 * courses (a transcript grade) and pass/fail courses are not asked.
 */
export async function getGoalPrompt(studentId: string): Promise<GoalPromptCourse[]> {
  const bundles = await getCourseBundles(studentId);
  const finals = loadFinalGrades(db, studentId);
  const out: GoalPromptCourse[] = [];
  for (const b of bundles) {
    if (finals.get(b.id) || isPassTarget(b.targetGrade)) continue;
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
