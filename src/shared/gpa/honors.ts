/**
 * Honors levels: the GPA each one needs. Pure. The suggested Latin-honors levels are only a starting point (schools
 * differ), so the student can rename, add or remove levels, or have none, in Settings; nothing here names a school.
 */

export interface HonorLevel {
  label: string;
  minGpa: number;
  /**
   * What the line is measured against. Absent means the cumulative GPA (honors, scholarships). "semester" lines (a
   * dean's list) are measured against one semester's GPA and are never honors levels.
   */
  scope?: "semester";
}

/** A GPA line the student keeps: their honors levels plus any of their own (scholarship minimums, dean's list). */
export type GpaLine = HonorLevel;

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

export const MAX_HONOR_LEVELS = 8;
const MAX_LABEL = 40;

/**
 * Checks the GPA lines a student typed: any number from none to eight, each with a name, a minimum GPA from 0 to 4.5
 * and optionally `scope: "semester"`. Names can't repeat, and neither can GPAs within one scope. Returned lowest
 * first. `null` input means "use the suggested levels"; an empty list means "no lines".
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
    if (r.scope !== undefined && r.scope !== null && r.scope !== "semester" && r.scope !== "cumulative")
      return { ok: false, message: `${label}: choose cumulative or semester.` };
    levels.push(r.scope === "semester" ? { label, minGpa, scope: "semester" } : { label, minGpa });
  }
  levels.sort((a, b) => a.minGpa - b.minGpa);
  const seen = new Set<string>();
  for (const l of levels) {
    const key = `${l.scope ?? "cumulative"}:${l.minGpa}`;
    if (seen.has(key)) return { ok: false, message: "Each line needs a different minimum GPA." };
    seen.add(key);
  }
  return { ok: true, levels };
}

/** Every GPA line to show: the student's own (an empty list means none), or the suggested honors when never set. */
export const gpaLines = (saved: readonly GpaLine[] | null | undefined): readonly GpaLine[] => saved ?? DEFAULT_HONORS;

/**
 * The honors levels: the cumulative lines only (a semester line such as a dean's list is not an honors level). The
 * student's own list, or the suggested ones when never set.
 */
export const honorLevels = (saved: readonly HonorLevel[] | null | undefined): readonly HonorLevel[] =>
  saved ? saved.filter((l) => l.scope !== "semester") : DEFAULT_HONORS;
