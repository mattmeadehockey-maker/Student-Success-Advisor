/**
 * Per-course grade context for ranking: shared by the Today screen and the
 * plan engine so both rank items the same way.
 */

import { summarizeCourse, toGradeInput, type CourseBundle } from "@/shared/db/mappers";
import type { Assignment } from "@/shared/db/schema";
import { itemShareOfFinal, type CourseGradeInput } from "@/shared/grades";
import type { PriorityInput } from "./priority";

export interface CourseContext {
  ref: { id: string; code: string; color: string };
  name: string;
  input: CourseGradeInput;
  currentPercent: number | null;
  targetGrade: string;
  targetPercent: number;
  categoryName: Map<string, string>;
}

export function courseContexts(bundles: CourseBundle[], now: Date): Map<string, CourseContext> {
  return new Map(
    bundles.map((b) => {
      const summary = summarizeCourse(b, now);
      return [
        b.id,
        {
          ref: { id: b.id, code: b.code, officialCode: b.officialCode, color: b.color },
          name: b.name,
          input: toGradeInput(b),
          currentPercent: summary.current.percent,
          targetGrade: summary.targetGrade,
          targetPercent: summary.targetPercent,
          categoryName: new Map(b.categories.map((c) => [c.id, c.name])),
        },
      ];
    }),
  );
}

export function priorityInputFor(
  ctx: CourseContext,
  a: Assignment | null,
  fallbackHours: number | null,
): PriorityInput {
  return {
    dueAt: a?.dueAt ?? null,
    shareOfFinal: a ? itemShareOfFinal(ctx.input, a.id) : 0,
    currentPercent: ctx.currentPercent,
    targetPercent: ctx.targetPercent,
    estimatedHours: a?.estimatedHours ?? fallbackHours,
  };
}
