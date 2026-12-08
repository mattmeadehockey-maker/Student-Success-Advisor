/**
 * Honors levels: the GPA each one needs. Pure. The suggested Latin-honors levels are only a starting point (schools
 * differ), so the student can rename, add or remove levels, or have none, in Settings; nothing here names a school.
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

export const MAX_HONOR_LEVELS = 6;
const MAX_LABEL = 40;

/**
 * Checks the honors levels a student typed: any number from none to six, each with a name and a minimum GPA from 0 to
 * 4.5. Names can't repeat and neither can GPAs. Returned lowest first. `null` input means "use the suggested levels";
 * an empty list means "my school has no honors".
 */
export function checkHonors(
  input: unknown,
): { ok: true; levels: HonorLevel[] | null } | { ok: false; message: string } {
  if (input === null) return { ok: true, levels: null };
  if (!Array.isArray(input)) return { ok: false, message: "Enter the honors levels again." };
  if (input.length > MAX_HONOR_LEVELS) return { ok: false, message: `Use ${MAX_HONOR_LEVELS} levels or fewer.` };
  const levels: HonorLevel[] = [];
  const names = new Set<string>();
  for (const [i, raw] of input.entries()) {
    const r = (raw ?? {}) as Record<string, unknown>;
    const label = typeof r.label === "string" ? r.label.trim() : "";
    if (!label || label.length > MAX_LABEL)
      return { ok: false, message: `Level ${i + 1}: give it a name of 1 to ${MAX_LABEL} characters.` };
    if (names.has(label.toLowerCase())) return { ok: false, message: `${label} is listed twice.` };
    names.add(label.toLowerCase());
    const minGpa = typeof r.minGpa === "number" ? r.minGpa : Number.NaN;
    if (!Number.isFinite(minGpa) || minGpa < 0 || minGpa > 4.5)
      return { ok: false, message: `${label}: the minimum GPA must be 0 to 4.5.` };
    levels.push({ label, minGpa });
  }
  levels.sort((a, b) => a.minGpa - b.minGpa);
  for (let i = 1; i < levels.length; i++)
    if (levels[i].minGpa === levels[i - 1].minGpa)
      return { ok: false, message: "Each level needs a different minimum GPA." };
  return { ok: true, levels };
}

/** The levels to show: the student's own (an empty list means no honors), or the suggested ones when never set. */
export const honorLevels = (saved: readonly HonorLevel[] | null | undefined): readonly HonorLevel[] =>
  saved ?? DEFAULT_HONORS;
