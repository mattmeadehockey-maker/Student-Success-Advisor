import "server-only";
import { and, count, eq } from "drizzle-orm";
import { canvasConnectionStatus } from "@/features/data/canvas/config";
import { geminiStatus } from "@/shared/gemini/config";
import { db } from "@/shared/db/client";
import { syllabusDocs, transcriptImports, type Student } from "@/shared/db/schema";
import { foundCourses } from "@/features/data/canvas/links";
import { chipStep, setupSteps, type SetupStep } from "@/features/home/lib/setup";

/** The three setup steps with what this student has done, shown or not. */
export function getSetupSteps(student: Student): SetupStep[] {
  const canvas = canvasConnectionStatus(student.id);
  const imported = db
    .select({ n: count() })
    .from(syllabusDocs)
    .where(and(eq(syllabusDocs.studentId, student.id), eq(syllabusDocs.status, "confirmed")))
    .get()!.n;
  return setupSteps({
    timezoneSet: student.timezoneSet,
    canvasConnected: canvas.feedSet || canvas.tokenSet || !!canvas.siteHost,
    geminiKeySet: geminiStatus(student.id).keySet,
    syllabusCount: imported,
    foundCount: foundCourses(db, student.id).filter((f) => f.suggested).length,
  });
}

/** The one "Finish setup" suggestion for Home, or null once nothing is left or the student closed it. */
export function getSetupChip(student: Student) {
  if (student.setupHidden) return null;
  const transcript = db
    .select({ n: count() })
    .from(transcriptImports)
    .where(eq(transcriptImports.studentId, student.id))
    .get()!.n;
  return chipStep(getSetupSteps(student), { transcriptAdded: transcript > 0 });
}

/** The first-run checklist (no longer shown on Home; kept for the tests). */
export function getSetupChecklist(student: Student): { steps: SetupStep[]; doneCount: number } | null {
  if (student.setupHidden) return null;
  const steps = getSetupSteps(student);
  const doneCount = steps.filter((s) => s.done).length;
  return doneCount === steps.length ? null : { steps, doneCount };
}
