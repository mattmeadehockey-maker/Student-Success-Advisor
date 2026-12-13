/**
 * Checks a degree plan against the progress report with no AI: which open requirements nothing covers, how heavy each
 * term is (registered plus planned), the credit total at graduation, and courses planned twice or already taken.
 */

import type { DegreeProgress, DegreeRequirement } from "../types";
import { FULL_TIME_CREDITS, HEAVY_TERM_CREDITS, type DegreePlan } from "./types";
import { parseTerm, termKey } from "./terms";

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
/**
 * The requirement a name the AI (or an old plan) gave means: an exact match ignoring case and spacing, else the
 * name with a trailing "[group]", quotes or punctuation dropped, else the one requirement whose name starts with it or
 * that it starts with. Null when none or more than one fits.
 */
export function matchRequirement(given: string, names: readonly string[]): string | null {
  const byNorm = new Map(names.map((n) => [norm(n), n]));
  const exact = byNorm.get(norm(given));
  if (exact) return exact;
  const clean = norm(given.replace(/\s*\[[^\]]*\]\s*$/, "").replace(/^["'“]+|["'”.:;]+$/g, ""));
  if (byNorm.has(clean)) return byNorm.get(clean)!;
  const near = names.filter((n) => clean.length >= 6 && (norm(n).startsWith(clean) || clean.startsWith(norm(n))));
  return near.length === 1 ? near[0] : null;
}

/** "FIN3520" and "FIN 3520" are the same course. */
export const codeKey = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");

export interface RegisteredCourse {
  code: string;
  title: string | null;
  credits: number | null;
}

/** Courses on the report that are in progress (registered), by term, each course once. */
export function registeredByTerm(progress: DegreeProgress): Map<string, RegisteredCourse[]> {
  const out = new Map<string, RegisteredCourse[]>();
  const seen = new Set<string>();
  for (const r of progress.requirements)
    for (const c of r.courses) {
      if (c.status !== "in-progress" || !c.term || !c.code) continue;
      const key = `${c.term}|${codeKey(c.code)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const list = out.get(c.term) ?? [];
      list.push({ code: c.code, title: c.title, credits: c.credits });
      out.set(c.term, list);
    }
  return out;
}

/** Every course code on the report (completed, transfer, in progress or planned there). */
export function reportCourseCodes(progress: DegreeProgress): Set<string> {
  return new Set(
    progress.requirements.flatMap((r) => r.courses.map((c) => c.code && codeKey(c.code))).filter(Boolean) as string[],
  );
}

/**
 * Requirements still open after what is registered: not satisfied, no status, or in progress but still saying what
 * it needs ("Minimum 2 Credit(s)").
 */
export function openRequirements(progress: DegreeProgress): DegreeRequirement[] {
  return progress.requirements.filter(
    (r) =>
      r.status === "not-satisfied" ||
      r.status === "unknown" ||
      (r.status === "in-progress" && r.remaining !== null && r.remaining.trim() !== ""),
  );
}

/** Calendar order for a term name; names that don't parse go first. */
export function sortKey(term: string): number {
  const t = parseTerm(term);
  return t ? termKey(t) : 0;
}

export interface TermLoad {
  term: string;
  registered: number;
  planned: number;
  total: number;
  flag: "part-time" | "heavy" | null;
}

export interface PlanCheck {
  open: DegreeRequirement[];
  /** Open requirements no planned course says it fills. */
  uncovered: string[];
  loads: TermLoad[];
  /** Completed + in progress + planned, and what the program requires (null if the report has no totals). */
  creditsAtGraduation: number | null;
  creditsRequired: number | null;
  /** Planned course codes already on the report or planned more than once. */
  repeats: string[];
}

export function checkPlan(progress: DegreeProgress, plan: DegreePlan): PlanCheck {
  const open = openRequirements(progress);
  const filled = new Set(plan.terms.flatMap((t) => t.courses.flatMap((c) => c.fills.map(norm))));
  const uncovered = open.map((r) => r.name).filter((n) => !filled.has(norm(n)));

  const registered = registeredByTerm(progress);
  const loads: TermLoad[] = [...plan.terms]
    .sort((a, b) => sortKey(a.term) - sortKey(b.term))
    .map((t) => {
      const reg = (registered.get(t.term) ?? []).reduce((s, c) => s + (c.credits ?? 0), 0);
      const planned = t.courses.reduce((s, c) => s + c.credits, 0);
      const total = reg + planned;
      const flag =
        total === 0 ? null : total < FULL_TIME_CREDITS ? "part-time" : total > HEAVY_TERM_CREDITS ? "heavy" : null;
      return { term: t.term, registered: reg, planned, total, flag };
    });

  const t = progress.totals;
  const planned = plan.terms.reduce((s, term) => s + term.courses.reduce((x, c) => x + c.credits, 0), 0);
  const creditsAtGraduation =
    t && t.creditsCompleted !== null ? t.creditsCompleted + (t.creditsInProgress ?? 0) + planned : null;

  const onReport = reportCourseCodes(progress);
  const seen = new Set<string>();
  const repeats = new Set<string>();
  for (const term of plan.terms)
    for (const c of term.courses) {
      if (!c.code) continue;
      const k = codeKey(c.code);
      if (onReport.has(k) || seen.has(k)) repeats.add(c.code);
      seen.add(k);
    }

  return {
    open,
    uncovered,
    loads,
    creditsAtGraduation,
    creditsRequired: t?.creditsRequired ?? null,
    repeats: [...repeats],
  };
}
