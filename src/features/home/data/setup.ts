import "server-only";
import { and, count, eq } from "drizzle-orm";
import { canvasConnectionStatus } from "@/features/data/canvas/config";
import { claudeStatus } from "@/shared/claude/config";
import { db } from "@/shared/db/client";
import { syllabusDocs, type Student } from "@/shared/db/schema";
import { setupSteps, type SetupStep } from "@/features/home/lib/setup";

/** The first-run checklist for the Calendar page, or null once it's finished or closed. */
export function getSetupChecklist(student: Student): { steps: SetupStep[]; doneCount: number } | null {
  if (student.setupHidden) return null;
  const canvas = canvasConnectionStatus(student.id);
  const imported = db
    .select({ n: count() })
    .from(syllabusDocs)
    .where(and(eq(syllabusDocs.studentId, student.id), eq(syllabusDocs.status, "confirmed")))
    .get()!.n;
  const steps = setupSteps({
    timezoneSet: student.timezoneSet,
    canvasConnected: canvas.feedSet || canvas.tokenSet || !!canvas.siteHost,
    claudeKeySet: claudeStatus(student.id).keySet,
    syllabusCount: imported,
  });
  const doneCount = steps.filter((s) => s.done).length;
  return doneCount === steps.length ? null : { steps, doneCount };
}
