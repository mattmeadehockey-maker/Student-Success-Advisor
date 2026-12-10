import "server-only";
import { and, eq, max } from "drizzle-orm";
import { cache } from "react";
import { connection } from "next/server";
import { getCourseBundles, getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { summarizeCourse, toGradeInput } from "@/shared/db/mappers";
import { syncState, transcriptImports } from "@/shared/db/schema";
import { isPassTarget, itemShareOfFinal } from "@/shared/grades";
import { listSemesters } from "@/shared/semesters/semesters";
import { kindOfWork } from "@/shared/stats/kind-of-work";
import { loadFinalGrades } from "@/features/data/transcript/history";
import { dueNotifications, withoutTurnedOff, type DueInput } from "./due";
import { examNeed } from "./exam-need";
import { pushNew } from "./push";
import { sendWebPush } from "./push-send";
import { listNotifications, syncNotifications, type SavedNotification } from "./store";

const ymd = (s: string) => new Date(`${s}T12:00:00Z`);

/**
 * The student's notifications, brought up to date: works out what is true now from their courses, transcript and
 * Canvas, saves new ones, resolves old ones, and returns what is showing. Cached per request, so the menu badge and
 * the page share one pass. Reads the session, so render the callers inside <Suspense>.
 */
export const getNotifications = cache(async (): Promise<SavedNotification[]> => {
  await connection();
  const student = await getCurrentStudent();
  const now = new Date();
  const bundles = await getCourseBundles(student.id);
  const finals = loadFinalGrades(db, student.id);

  const semesters: DueInput["semesters"] = listSemesters(db, student.id).map((s) => {
    const mine = bundles.filter((b) => b.semesterId === s.id);
    const starts = mine.map((b) => ymd(b.termStartDate).getTime());
    const dues = mine.flatMap((b) => b.assignments.map((a) => a.dueAt?.getTime() ?? null)).filter((t) => t !== null);
    return {
      id: s.id,
      name: s.name,
      start: starts.length ? new Date(Math.min(...starts)) : null,
      lastDue: dues.length ? new Date(Math.max(...dues)) : null,
    };
  });

  const deadlines: DueInput["deadlines"] = [];
  const grades: DueInput["grades"] = [];
  for (const b of bundles) {
    const input = toGradeInput(b);
    const kindOfCategory = new Map(b.categories.map((c) => [c.id, kindOfWork(c.name)]));
    for (const a of b.assignments) {
      if (!a.dueAt || (a.status !== "upcoming" && a.status !== "missing") || a.isExtraCredit) continue;
      const exam = kindOfCategory.get(a.categoryId ?? "") === "exam" || kindOfWork(a.title) === "exam";
      deadlines.push({
        needed: exam && !finals.get(b.id) ? examNeed(b, input, a.id) : null,
        id: a.id,
        courseId: b.id,
        course: b.displayName?.trim() || b.code,
        title: a.title,
        dueAt: a.dueAt,
        exam,
        share: itemShareOfFinal(input, a.id),
      });
    }
    if (!b.targetGrade || isPassTarget(b.targetGrade) || finals.get(b.id)) continue;
    const s = summarizeCourse(b, now);
    grades.push({
      id: b.id,
      code: s.code,
      letter: s.current.letter,
      goal: b.targetGrade,
      percent: s.current.percent,
      targetPercent: s.targetPercent,
    });
  }

  const applied = db
    .select({ at: max(transcriptImports.appliedAt) })
    .from(transcriptImports)
    .where(and(eq(transcriptImports.studentId, student.id), eq(transcriptImports.status, "applied")))
    .get();
  const canvasRow = db
    .select()
    .from(syncState)
    .where(and(eq(syncState.studentId, student.id), eq(syncState.source, "canvas")))
    .get();

  // A kind the student turned off is left out, so any already showing are resolved (and come back if turned on again).
  const fresh = syncNotifications(
    db,
    student.id,
    withoutTurnedOff(
      dueNotifications({
        now,
        timeZone: student.timezone,
        semesters,
        lastTranscriptAt: applied?.at ?? null,
        deadlines,
        grades,
        canvas: canvasRow ? { lastSyncedAt: canvasRow.lastSyncedAt, lastError: canvasRow.lastError } : null,
      }),
      student.notificationsOff,
    ),
    now,
  );
  void pushNew(db, student.id, fresh, sendWebPush);
  return listNotifications(db, student.id);
});
