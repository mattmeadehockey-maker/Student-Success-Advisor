/**
 * Latin-honors levels: the GPA each one needs. Pure. The defaults are only a starting point (schools differ), so the
 * student can change every cutoff in Settings; nothing here names a school.
 */

export interface HonorLevel {
  label: string;
  minGpa: number;
}

/** Lowest to highest. */
export const DEFAULT_HONORS: readonly HonorLevel[] = [
  { label: "Cum laude", minGpa: 3.3 },
  { label: "Magna cum laude", minGpa: 3.5 },
  { label: "Summa cum laude", minGpa: 3.75 },
];

export interface HonorsStatus {
  /** The highest level the GPA reaches, or null below the lowest. */
  earned: HonorLevel | null;
  /** The next level up, or null at the top. */
  next: HonorLevel | null;
}

export function honorsStatus(gpa: number | null, levels: readonly HonorLevel[]): HonorsStatus {
  const sorted = [...levels].sort((a, b) => a.minGpa - b.minGpa);
  if (gpa === null) return { earned: null, next: sorted[0] ?? null };
  let earned: HonorLevel | null = null;
  for (const level of sorted) if (gpa >= level.minGpa - 1e-9) earned = level;
  const next = sorted.find((l) => l.minGpa > gpa + 1e-9) ?? null;
  return { earned, next };
}

/** Reads the three cutoffs from a form: each must be a GPA from 0 to 4.5 and they must rise. Empty fields mean "use the defaults". */
export function parseHonors(
  values: readonly (string | null)[],
): { ok: true; levels: HonorLevel[] | null } | { ok: false; message: string } {
  if (values.every((v) => v === null || v.trim() === "")) return { ok: true, levels: null };
  const numbers = values.map((v) => (v === null || v.trim() === "" ? Number.NaN : Number(v)));
  if (numbers.some((n) => !Number.isFinite(n) || n < 0 || n > 4.5))
    return { ok: false, message: "Enter all three cutoffs as GPAs from 0 to 4.5, or leave all three empty." };
  for (let i = 1; i < numbers.length; i++)
    if (numbers[i] <= numbers[i - 1])
      return { ok: false, message: "Each level needs a higher GPA than the one before." };
  return { ok: true, levels: DEFAULT_HONORS.map((d, i) => ({ label: d.label, minGpa: numbers[i] })) };
}

/** The levels to show: the student's own, or the defaults. */
export const honorLevels = (saved: readonly HonorLevel[] | null | undefined): readonly HonorLevel[] =>
  saved && saved.length > 0 ? saved : DEFAULT_HONORS;
