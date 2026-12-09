/**
 * Database course rows → what the statistics read. Pure: no database access, so it is unit-testable.
 */

import { toGradeInput, type CourseBundle } from "@/shared/db/mappers";
import { cleanDisplayName } from "@/shared/lib/course-name";
import type { StatsCourse } from "./types";

export function toStatsCourse(bundle: CourseBundle): StatsCourse {
  const categoryName = new Map(bundle.categories.map((c) => [c.id, c.name]));
  return {
    id: bundle.id,
    code: bundle.code,
    name: bundle.name,
    displayName: cleanDisplayName(bundle.displayName),
    color: bundle.color,
    gradedCredits: bundle.gradedCredits,
    targetGrade: bundle.targetGrade,
    goalSetAt: bundle.goalSetAt,
    passingPercent: bundle.passingPercent,
    termStartDate: bundle.termStartDate,
    weights: bundle.categories.map((c) => ({
      id: c.id,
      name: c.name,
      weight: c.weight,
      canvasWeight: c.canvasSnapshot?.weight ?? null,
    })),
    input: toGradeInput(bundle),
    items: bundle.assignments.map((a) => ({
      id: a.id,
      title: a.title,
      categoryId: a.categoryId,
      categoryName: (a.categoryId && categoryName.get(a.categoryId)) || "Uncategorized",
      pointsPossible: a.pointsPossible,
      score: a.score,
      status: a.status,
      isExtraCredit: a.isExtraCredit,
      dueAt: a.dueAt,
      gradedAt: a.gradedAt,
      estimatedHours: a.estimatedHours,
      submittedAt: a.submittedAt,
      secondsLate: a.secondsLate,
      pointsDeducted: a.pointsDeducted,
      classStats:
        a.classMean != null && a.classMin != null && a.classMax != null && a.classMedian != null
          ? {
              min: a.classMin,
              q1: a.classQ1 ?? a.classMin,
              median: a.classMedian,
              q3: a.classQ3 ?? a.classMax,
              max: a.classMax,
              mean: a.classMean,
            }
          : null,
    })),
  };
}
