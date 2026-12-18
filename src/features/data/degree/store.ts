/**
 * Degree report rows, always scoped by student. The db is passed in so tests use an in-memory database. The newest
 * ready report is the student's current degree progress; older ones are kept until the student removes them, and
 * only the last few are kept at all.
 */

import { and, desc, eq, gte } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { degreeReports, type DegreeReport } from "@/shared/db/schema";
import { setReportedGraduationDate } from "@/shared/institution/graduation";
import type { DegreeProgress } from "./types";

/** At most this many reports a day (each one is an AI read). */
export const MAX_DEGREE_READS_PER_DAY = 5;
/** Older reports beyond this many are deleted when a new one is read. */
export const KEEP_DEGREE_REPORTS = 5;

export function degreeAllowance(
  db: Db,
  studentId: string,
  now = new Date(),
): { ok: true } | { ok: false; message: string } {
  const since = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const today = db
    .select({ id: degreeReports.id })
    .from(degreeReports)
    .where(and(eq(degreeReports.studentId, studentId), gte(degreeReports.uploadedAt, since)))
    .all().length;
  if (today >= MAX_DEGREE_READS_PER_DAY)
    return { ok: false, message: "That's a lot of progress reports for one day. Try again tomorrow." };
  return { ok: true };
}

export function startDegreeReport(db: Db, studentId: string, fileName: string): DegreeReport {
  return db.insert(degreeReports).values({ studentId, fileName, status: "extracting" }).returning().get();
}

export function finishDegreeReport(db: Db, studentId: string, id: string, progress: DegreeProgress, model: string) {
  db.update(degreeReports)
    .set({ status: "ready", progressJson: progress, model, error: null })
    .where(and(eq(degreeReports.id, id), eq(degreeReports.studentId, studentId)))
    .run();
  setReportedGraduationDate(db, studentId, progress.expectedGraduation);
  pruneDegreeReports(db, studentId);
}

export function failDegreeReport(db: Db, studentId: string, id: string, message: string) {
  db.update(degreeReports)
    .set({ status: "failed", error: message })
    .where(and(eq(degreeReports.id, id), eq(degreeReports.studentId, studentId)))
    .run();
}

export function listDegreeReports(db: Db, studentId: string): DegreeReport[] {
  return db
    .select()
    .from(degreeReports)
    .where(eq(degreeReports.studentId, studentId))
    .orderBy(desc(degreeReports.uploadedAt))
    .all();
}

/** The student's current degree progress: the newest report that was read. */
export function currentDegreeReport(
  db: Db,
  studentId: string,
): (DegreeReport & { progressJson: DegreeProgress }) | null {
  const row = db
    .select()
    .from(degreeReports)
    .where(and(eq(degreeReports.studentId, studentId), eq(degreeReports.status, "ready")))
    .orderBy(desc(degreeReports.uploadedAt))
    .limit(1)
    .get();
  return row?.progressJson ? { ...row, progressJson: row.progressJson } : null;
}

export function deleteDegreeReport(db: Db, studentId: string, id: string): boolean {
  if (typeof id !== "string" || id.length > 64) return false;
  const res = db
    .delete(degreeReports)
    .where(and(eq(degreeReports.id, id), eq(degreeReports.studentId, studentId)))
    .run();
  return res.changes > 0;
}

function pruneDegreeReports(db: Db, studentId: string) {
  const extra = listDegreeReports(db, studentId).slice(KEEP_DEGREE_REPORTS);
  for (const r of extra) deleteDegreeReport(db, studentId, r.id);
}
