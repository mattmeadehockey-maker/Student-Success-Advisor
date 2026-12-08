/**
 * Grade mixes for the classes you have left: every combination of letters (order doesn't matter), the cumulative GPA
 * each one ends at, and the honors level it reaches. Pure.
 */

import { honorsStatus, pointsFor, type GradeScaleRow, type HonorLevel } from "@/shared/gpa";

export interface Mix {
  /** Best letter first, e.g. ["A", "A", "B+"]. */
  letters: string[];
  gpa: number;
  /** The highest honors level this GPA reaches, or null below the lowest. */
  level: string | null;
}

export interface MixBand {
  /** The level's name, or null for "below the lowest line". */
  level: string | null;
  minGpa: number | null;
  mixes: Mix[];
  /** The lowest mix that still lands here, and the best one. */
  lowest: Mix;
  best: Mix;
}

/** Hard stop so a silly class count can't build millions of combinations. */
export const MAX_MIX_CLASSES = 8;

/** Credits left to take after this semester, or null when the requirement isn't set. */
export function creditsLeft(required: number | null, earned: number, inProgress: number): number | null {
  return required === null ? null : Math.max(0, required - earned - inProgress);
}

/** How many classes of `creditsPer` credits fill the credits left (rounded up). */
export function classesFor(left: number, creditsPer: number): number {
  return creditsPer > 0 ? Math.max(0, Math.ceil(left / creditsPer - 1e-9)) : 0;
}

function combos(letters: readonly string[], size: number): string[][] {
  const out: string[][] = [];
  const go = (start: number, acc: string[]) => {
    if (acc.length === size) {
      out.push(acc);
      return;
    }
    for (let i = start; i < letters.length; i++) go(i, [...acc, letters[i]]);
  };
  go(0, []);
  return out;
}

/** Every mix of `classes` classes, each worth `creditsPer` credits, highest GPA first. `letters` run best to worst. */
export function gradeMixes(
  base: { credits: number; qualityPoints: number },
  classes: number,
  creditsPer: number,
  letters: readonly string[],
  rows: readonly GradeScaleRow[],
  levels: readonly HonorLevel[],
): Mix[] {
  if (classes < 1 || classes > MAX_MIX_CLASSES || creditsPer <= 0 || letters.length === 0) return [];
  const pts = letters.map((l) => pointsFor(rows, l));
  if (pts.some((p) => p === null)) return [];
  const pointsOf = new Map(letters.map((l, i) => [l, pts[i]!]));
  const newCredits = classes * creditsPer;
  const mixes = combos(letters, classes).map((set): Mix => {
    const qp = set.reduce((sum, l) => sum + pointsOf.get(l)! * creditsPer, 0);
    const gpa = Math.round(((base.qualityPoints + qp) / (base.credits + newCredits)) * 100) / 100;
    return { letters: set, gpa, level: honorsStatus(gpa, levels).earned?.label ?? null };
  });
  return mixes.sort((a, b) => b.gpa - a.gpa);
}

/** The mixes grouped by honors level, highest level first, then "none". Levels no mix reaches are left out. */
export function groupByLevel(mixes: readonly Mix[], levels: readonly HonorLevel[]): MixBand[] {
  const order = [...levels].sort((a, b) => b.minGpa - a.minGpa);
  const bands: MixBand[] = [];
  for (const l of [...order, null]) {
    const label = l ? l.label : null;
    const inBand = mixes.filter((m) => m.level === label);
    if (inBand.length === 0) continue;
    bands.push({
      level: label,
      minGpa: l ? l.minGpa : null,
      mixes: inBand,
      best: inBand[0],
      lowest: inBand[inBand.length - 1],
    });
  }
  return bands;
}

export interface SensitivityRow {
  /** How many of the classes earn the top letter. */
  tops: number;
  /** One cell per "the rest earn …" letter. */
  cells: { rest: string; gpa: number; level: string | null }[];
}

/**
 * A sensitivity table: rows are how many of the classes earn the top letter, columns are what the others earn.
 * Rows run from every class at the top letter down to none. Needs two or more letters; `letters` run best to worst.
 */
export function sensitivityTable(
  base: { credits: number; qualityPoints: number },
  classes: number,
  creditsPer: number,
  letters: readonly string[],
  rows: readonly GradeScaleRow[],
  levels: readonly HonorLevel[],
): SensitivityRow[] {
  if (classes < 1 || classes > MAX_MIX_CLASSES || creditsPer <= 0 || letters.length < 2) return [];
  const top = pointsFor(rows, letters[0]);
  if (top === null) return [];
  const rests = letters.slice(1);
  const restPoints = rests.map((l) => pointsFor(rows, l));
  if (restPoints.some((p) => p === null)) return [];
  const credits = base.credits + classes * creditsPer;
  const out: SensitivityRow[] = [];
  for (let tops = classes; tops >= 0; tops--) {
    out.push({
      tops,
      cells: rests.map((rest, i) => {
        const qp = (tops * top + (classes - tops) * restPoints[i]!) * creditsPer;
        const gpa = Math.round(((base.qualityPoints + qp) / credits) * 100) / 100;
        return { rest, gpa, level: honorsStatus(gpa, levels).earned?.label ?? null };
      }),
    });
  }
  return out;
}
