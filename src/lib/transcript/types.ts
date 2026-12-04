/**
 * Plain constants and shapes for transcript history. No imports, so the database schema, the GPA maths and the
 * client-side review screen can all share them.
 */

/** How a transcript row is treated by GPA and credit totals; the rules live in src/lib/gpa.ts. */
export const TRANSCRIPT_GRADE_TYPES = [
  "letter",
  "pass-fail",
  "withdrawal",
  "incomplete",
  "in-progress",
  "transfer",
  "ap-test",
  "repeated",
] as const;

export type TranscriptGradeType = (typeof TRANSCRIPT_GRADE_TYPES)[number];

/** Plain-language names for the grade types, as shown in the review screen. */
export const GRADE_TYPE_LABELS: Record<TranscriptGradeType, string> = {
  letter: "Letter grade",
  "pass-fail": "Pass / fail",
  withdrawal: "Withdrawal",
  incomplete: "Incomplete",
  "in-progress": "In progress",
  transfer: "Transfer credit",
  "ap-test": "AP or test credit",
  repeated: "Repeated (not counted)",
};

/** Which value the student kept when the transcript and the app disagreed. */
export const TRANSCRIPT_CHOICES = ["transcript", "app"] as const;
export type TranscriptChoice = (typeof TRANSCRIPT_CHOICES)[number];

/** The totals a transcript prints under a term ("Period Totals" or "Cumulative Totals"). */
export interface TranscriptTotals {
  creditsEarned: number | null;
  gradePoints: number | null;
  gpaCredits: number | null;
  gpa: number | null;
}
