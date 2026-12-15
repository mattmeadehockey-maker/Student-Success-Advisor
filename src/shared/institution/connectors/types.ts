/**
 * How an institution's official records reach the app. A source only READS: there is no method to register, drop or file
 * anything, on purpose (the platform advises; students act in Workday). Every source returns the same DegreeProgress
 * shape the PDF reader produces, so the Degree tab, the planner and the Advisor work unchanged on official data.
 */

import type { DegreeProgress } from "@/features/data/degree/types";

/** How the institution names one student in its own system. Never the app's student id. */
export interface RecordRef {
  /** The id the institution's system uses (for Workday, the student's reference id). */
  institutionStudentId: string;
}

export interface AcademicRecordSource {
  /** Short stable name, shown to admins ("workday-report", "sample"). */
  id: string;
  readProgress(ref: RecordRef): Promise<DegreeProgress>;
}

/** The source could not be reached or answered with something unusable. The message is safe to show an admin. */
export class RecordSourceError extends Error {
  constructor(
    message: string,
    readonly kind: "not-configured" | "unreachable" | "refused" | "bad-data",
  ) {
    super(message);
    this.name = "RecordSourceError";
  }
}
