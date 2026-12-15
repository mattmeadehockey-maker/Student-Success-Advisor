/**
 * Stores a progress reading that came from a school's official records (not a student's PDF) the same way the PDF
 * reader does, so the Degree tab, the planner and the Advisor use it unchanged. No Next imports.
 */

import type { Db } from "@/shared/db/connection";
import { RecordSourceError, type AcademicRecordSource, type RecordRef } from "@/shared/institution/connectors/types";
import { institutionOfStudent } from "@/shared/institution/institutions";
import { failDegreeReport, finishDegreeReport, startDegreeReport } from "./store";

export const OFFICIAL_FILE_NAME = "Workday (official record)";

export type OfficialSyncResult = { ok: true; reportId: string } | { ok: false; message: string };

/** Reads one student's official progress and saves it as their newest report. Only for a student covered by a school. */
export async function syncOfficialProgress(
  db: Db,
  source: AcademicRecordSource,
  studentId: string,
  ref: RecordRef,
): Promise<OfficialSyncResult> {
  if (!institutionOfStudent(db, studentId)) return { ok: false, message: "This student is not covered by a school." };
  const report = startDegreeReport(db, studentId, OFFICIAL_FILE_NAME);
  try {
    const progress = await source.readProgress(ref);
    finishDegreeReport(db, studentId, report.id, progress, source.id);
    return { ok: true, reportId: report.id };
  } catch (e) {
    const message = e instanceof RecordSourceError ? e.message : "The official record could not be read.";
    failDegreeReport(db, studentId, report.id, message);
    return { ok: false, message };
  }
}
