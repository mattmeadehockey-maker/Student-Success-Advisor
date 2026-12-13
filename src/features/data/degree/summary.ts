/**
 * Pure helpers over a degree progress reading: counts by status, the groups in printed order, and the lines the
 * Advisor's fact sheet carries. No database, so tests feed them plain objects.
 */

import {
  REQUIREMENT_STATUS_LABELS,
  type DegreeProgress,
  type DegreeRequirement,
  type RequirementStatus,
} from "./types";

/**
 * A short program name for headings. Workday prints the whole path ("Babson College/Undergraduate (Undergraduate
 * Program/Finance Concentration/Legal Studies Concentration)"); the part in brackets names the programs, so show
 * those joined with " · ". Anything else is shown as printed.
 */
export function programLabel(program: string | null): string | null {
  const inner = program?.match(/\(([^()]+)\)\s*$/)?.[1];
  const parts = inner
    ?.split("/")
    .map((p) => p.trim())
    .filter(Boolean);
  return parts && parts.length > 1 ? parts.join(" · ") : program;
}

/** "Catalog 2024-2025", or "Requirements effective 01/16/2024" when the report printed a date instead of a year. */
export function catalogLabel(catalogYear: string | null): string | null {
  if (!catalogYear) return null;
  return /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(catalogYear.trim())
    ? `Requirements effective ${catalogYear.trim()}`
    : `Catalog ${catalogYear}`;
}

export interface DegreeSummary {
  total: number;
  counts: Record<RequirementStatus, number>;
  /** Share of requirements done (0-1); in-progress ones count half. Null when there are none. */
  share: number | null;
  /** Credits share, when the report prints both totals. */
  creditShare: number | null;
}

export function summarize(progress: DegreeProgress): DegreeSummary {
  const counts: Record<RequirementStatus, number> = { satisfied: 0, "in-progress": 0, "not-satisfied": 0, unknown: 0 };
  for (const r of progress.requirements) counts[r.status] += 1;
  const total = progress.requirements.length;
  const share = total ? (counts.satisfied + counts["in-progress"] / 2) / total : null;
  const t = progress.totals;
  const creditShare =
    t?.creditsRequired && t.creditsRequired > 0 && t.creditsCompleted != null
      ? Math.min(1, t.creditsCompleted / t.creditsRequired)
      : null;
  return { total, counts, share, creditShare };
}

/** Requirements by their printed heading, keeping the report's order (ungrouped ones under "Requirements"). */
export function groupRequirements(progress: DegreeProgress): { group: string; items: DegreeRequirement[] }[] {
  const out: { group: string; items: DegreeRequirement[] }[] = [];
  for (const r of progress.requirements) {
    const group = r.group?.trim() || "Requirements";
    const last = out.at(-1);
    const existing = last?.group === group ? last : out.find((g) => g.group === group);
    if (existing) existing.items.push(r);
    else out.push({ group, items: [r] });
  }
  return out;
}

/** Still-open requirements first, then in progress, then done: what the student acts on comes first. */
export function openFirst(items: readonly DegreeRequirement[]): DegreeRequirement[] {
  const rank: Record<RequirementStatus, number> = { "not-satisfied": 0, unknown: 1, "in-progress": 2, satisfied: 3 };
  return [...items].sort((a, b) => rank[a.status] - rank[b.status]);
}

/** The fact-sheet section for the Advisor: Workday's own reading of where the student stands, line by line. */
export function degreeFactLines(progress: DegreeProgress, readOn: string): string[] {
  const out: string[] = [];
  const head = [progress.program, progress.catalogYear && `catalog ${progress.catalogYear}`].filter(Boolean).join(", ");
  out.push(`## Degree progress (from the student's uploaded progress report, read ${readOn})`);
  out.push(
    "This is the school's own record of which requirements are met. Use it for requirement questions instead of working them out from the transcript; it may be out of date for courses taken since it was run.",
  );
  if (head) out.push(`Program: ${head}`);
  if (progress.reportDate) out.push(`Report run: ${progress.reportDate}`);
  const t = progress.totals;
  if (t && (t.creditsRequired != null || t.creditsCompleted != null))
    out.push(
      `Credits: ${t.creditsCompleted ?? "?"} completed, ${t.creditsInProgress ?? 0} in progress, ${t.creditsRequired ?? "?"} required`,
    );
  for (const g of groupRequirements(progress)) {
    out.push(`### ${g.group}`);
    for (const r of g.items) {
      const used = r.courses.map(
        (c) => `${c.code}${c.grade ? ` ${c.grade}` : c.status === "in-progress" ? " (in progress)" : ""}`,
      );
      const parts = [
        `- ${r.name}: ${REQUIREMENT_STATUS_LABELS[r.status]}`,
        r.remaining && `still needs ${r.remaining}`,
        used.length && `counted: ${used.join(", ")}`,
      ].filter(Boolean);
      out.push(parts.join("; "));
    }
  }
  return out;
}
