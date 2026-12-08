import { currentGrade, targetPercentFor } from "@/shared/grades";
import { buildWhatIf, projectFinal, usualScores } from "@/features/courses/lib/what-if";
import { goalsRing, onTimeRing, type GoalCourse } from "@/features/home/lib/rings";
import type { StatsCourse } from "@/shared/stats/types";

/** Projected final at the student's usual scores, and the goal, for one course. */
export function goalCourse(course: StatsCourse): GoalCourse {
  const scale = course.input.scale;
  const goalPercent = targetPercentFor(course.targetGrade, scale, course.passingPercent);
  const current = currentGrade(course.input).percent;
  if (current === null) return { projectedPercent: null, goalPercent };
  const model = buildWhatIf(course.input, current);
  return { projectedPercent: projectFinal(course.input, usualScores(model)), goalPercent };
}

export function goalsFor(courses: StatsCourse[]) {
  return goalsRing(courses.map(goalCourse));
}

export function onTimeFor(courses: StatsCourse[], now: Date) {
  return onTimeRing(
    courses
      .flatMap((c) => c.items.filter((i) => i.status !== "excused"))
      .map((i) => ({
        dueAt: i.dueAt,
        submittedAt: i.submittedAt,
      })),
    now,
  );
}
