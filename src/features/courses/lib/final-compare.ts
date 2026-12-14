/**
 * Compares the final mark a student reports (what the teacher gave) with the mark their entered scores work out to.
 * Pure. The reported mark is the one that counts; this only says how far apart the two are.
 */

export interface FinalCompareInput {
  /** The reported letter (or "Pass" / "Fail"). */
  reportedLetter: string;
  /** The reported percent, when the student gave one. */
  reportedPercent: number | null;
  /** What the entered scores work out to; null when nothing is graded yet. */
  calculatedPercent: number | null;
  calculatedLetter: string | null;
}

export interface FinalCompare {
  /** same: letters agree (and percents, if both known, are within a point); differs: they disagree; unknown: no calculated mark. */
  kind: "same" | "differs" | "unknown";
  /** Reported minus calculated percent points, rounded to one decimal; null when either percent is missing. */
  gap: number | null;
  /** One plain sentence for the Assignments tab. */
  message: string;
}

const pct = (n: number) => `${Math.round(n * 10) / 10}%`;

export function compareFinal(i: FinalCompareInput): FinalCompare {
  const { reportedLetter, reportedPercent, calculatedPercent, calculatedLetter } = i;
  if (calculatedPercent === null)
    return {
      kind: "unknown",
      gap: null,
      message: `No scores are entered yet, so there is nothing to compare. ${reportedLetter} is what counts.`,
    };
  const gap = reportedPercent === null ? null : Math.round((reportedPercent - calculatedPercent) * 10) / 10;
  const passFail = reportedLetter === "Pass" || reportedLetter === "Fail";
  if (passFail && reportedPercent === null)
    return {
      kind: "unknown",
      gap: null,
      message: `Your entered scores work out to ${pct(calculatedPercent)}. Your teacher's ${reportedLetter} is what counts.`,
    };
  const sameLetter =
    passFail || calculatedLetter === null ? gap !== null && Math.abs(gap) < 1 : reportedLetter === calculatedLetter;
  const mine = `${pct(calculatedPercent)}${calculatedLetter && !passFail ? ` (${calculatedLetter})` : ""}`;
  const theirs = `${reportedPercent !== null ? `${pct(reportedPercent)} ` : ""}${reportedLetter}`.trim();
  if (sameLetter && (gap === null || Math.abs(gap) < 1))
    return {
      kind: "same",
      gap,
      message: `Your entered scores work out to ${mine}, which matches your teacher's ${theirs}.`,
    };
  return {
    kind: "differs",
    gap,
    message: `Your entered scores work out to ${mine}; your teacher gave ${theirs}. The ${reportedLetter} is what counts.`,
  };
}
