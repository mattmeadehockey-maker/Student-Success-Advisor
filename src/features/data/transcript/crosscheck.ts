/**
 * Compares a transcript row with the app course it was matched to (same term and official code): the final grade
 * and the credits. A difference is shown as a warning; the student then keeps the transcript's value or the app's,
 * and the choice is saved with the row. No grade is computed here: the app's letter comes from the grade engine.
 */

import { pointsFor, type GradeScaleRow } from "@/shared/gpa";
import type { TranscriptChoice, TranscriptGradeType } from "./types";

export type CheckField = "grade" | "credits";

export interface FieldCheck {
  /** What the transcript says. */
  transcript: string;
  /** What the app says. */
  app: string;
  /** Null until the student decides. "transcript" keeps the official value; "app" overrides it. */
  choice: TranscriptChoice | null;
}

export interface RowCheck {
  grade: FieldCheck | null;
  credits: FieldCheck | null;
  /** Differences the student hasn't decided about yet. */
  open: number;
  /** Differences where the student kept the app's value. */
  overridden: number;
}

export interface CheckInput {
  gradeType: TranscriptGradeType;
  grade: string | null;
  creditsAttempted: number;
  gradeChoice: TranscriptChoice | null;
  creditsChoice: TranscriptChoice | null;
}

export interface AppValues {
  /** The letter the app's grade engine gives the course today, or null with no grade yet. */
  letter: string | null;
  gradedCredits: number | null;
}

const sameCredits = (a: number, b: number) => Math.abs(a - b) < 0.001;
const credits = (n: number) => String(Math.round(n * 100) / 100);

/** Whether two letters are worth the same GPA points ("A+" and "A" are). Falls back to plain comparison. */
export function sameLetter(a: string, b: string, scale: readonly GradeScaleRow[]): boolean {
  const pa = pointsFor(scale, a.trim());
  const pb = pointsFor(scale, b.trim());
  return pa !== null && pb !== null ? pa === pb : a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * The differences between a transcript row and its matched app course. Only letter-graded rows are compared on
 * grade (a pass/fail or withdrawn course has no letter to compare), and a row still in progress compares nothing.
 */
export function crossCheckRow(row: CheckInput, app: AppValues, scale: readonly GradeScaleRow[]): RowCheck {
  let grade: FieldCheck | null = null;
  let creditCheck: FieldCheck | null = null;
  if (row.gradeType !== "in-progress") {
    if (row.gradeType === "letter" && row.grade && app.letter && !sameLetter(row.grade, app.letter, scale))
      grade = { transcript: row.grade, app: app.letter, choice: row.gradeChoice };
    if (
      (row.gradeType === "letter" || row.gradeType === "pass-fail") &&
      app.gradedCredits !== null &&
      row.creditsAttempted > 0 &&
      !sameCredits(row.creditsAttempted, app.gradedCredits)
    )
      creditCheck = {
        transcript: credits(row.creditsAttempted),
        app: credits(app.gradedCredits),
        choice: row.creditsChoice,
      };
  }
  const fields = [grade, creditCheck].filter((f): f is FieldCheck => f !== null);
  return {
    grade,
    credits: creditCheck,
    open: fields.filter((f) => f.choice === null).length,
    overridden: fields.filter((f) => f.choice === "app").length,
  };
}
