/**
 * Section 6, "Gradebook audit": things that may be wrong in the gradebook and are worth a second look.
 *
 * Only checks we have data for run. Today that is:
 * - weights: a category weighs something different here than Canvas last reported (only where Canvas
 *   weights its groups at all, and not for empty Canvas groups the syllabus replaced; the grade here
 *   follows the syllabus, so a difference is worth confirming).
 * - low outliers: a score far below the student's own average in that course (a typo, a wrong zero).
 * - late penalties: Canvas took points off work that was handed in before the deadline.
 * - ungraded work: handed in, worth points, and still without a grade two weeks or more later.
 * The last two need the submission times Canvas reports; courses without any are skipped.
 *
 * A finding is a prompt to check, not a verdict.
 */

import { UNGRADED_AFTER_DAYS, UNGRADED_HIGH_DAYS, UNGRADED_MEDIUM_DAYS } from "./constants";
import { stdev, mean, scoredItems, type ScoredItemContext } from "./shared";
import type { StatsCourse } from "./types";

export type Severity = "high" | "medium" | "low";
export const SEVERITY_ORDER: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

/** A weight difference this many points or more is Medium; the second number makes it High. */
export const WEIGHT_MEDIUM = 3;
export const WEIGHT_HIGH = 10;
/** Weights closer than this are the same (Canvas stores them rounded). */
export const WEIGHT_TOLERANCE = 0.5;
/** A score this many standard deviations (the usual spread of your scores in the course) below your average there is flagged; the later two raise severity. */
export const OUTLIER_SD = 2;
export const OUTLIER_MEDIUM_SD = 2.5;
export const OUTLIER_HIGH_SD = 3;
/** ...and it must also sit at least this many points below the average, so a tiny spread can't flag a 98 among 100s. */
export const OUTLIER_MIN_DROP = 10;
/** A course needs this many scores before its spread means anything. */
export const OUTLIER_MIN_SCORES = 5;

export interface AuditFinding {
  id: string;
  check: "weights" | "outlier" | "late-penalty" | "ungraded";
  severity: Severity;
  courseId: string;
  code: string;
  color: string;
  title: string;
  /** Plain English: what looks off and why it may matter. */
  detail: string;
  /** Where to go to check. */
  link: { href: string; label: string };
}

export interface AuditCheck {
  id: AuditFinding["check"];
  label: string;
  /** Whether we had data to run it. */
  ran: boolean;
  /** Why it could not run, or what it covered. */
  note: string;
  findings: number;
}

export interface Audit {
  findings: AuditFinding[];
  checks: AuditCheck[];
  takeaway: string | null;
}

const pts = (n: number) => `${Math.round(n * 10) / 10}`;

const DAY = 86_400_000;
const HOUR = 3_600_000;

/** A late penalty is worse the bigger a share of the assignment it took. */
function penaltySeverity(share: number): Severity {
  return share >= 10 ? "high" : share >= 3 ? "medium" : "low";
}

function ungradedSeverity(days: number): Severity {
  return days >= UNGRADED_HIGH_DAYS ? "high" : days >= UNGRADED_MEDIUM_DAYS ? "medium" : "low";
}

function weightSeverity(diff: number): Severity {
  return diff >= WEIGHT_HIGH ? "high" : diff >= WEIGHT_MEDIUM ? "medium" : "low";
}

function outlierSeverity(z: number): Severity {
  return z >= OUTLIER_HIGH_SD ? "high" : z >= OUTLIER_MEDIUM_SD ? "medium" : "low";
}

// ---------------------------------------------------------------------------

function weightFindings(courses: readonly StatsCourse[]): { findings: AuditFinding[]; checked: number } {
  const findings: AuditFinding[] = [];
  let checked = 0;
  for (const course of courses) {
    if (course.input.mode !== "weighted") continue;
    const reported = course.weights.filter((w) => w.canvasWeight !== null);
    // Canvas reports 0 for every group when it doesn't weight by group: nothing to compare against.
    if (!reported.some((w) => (w.canvasWeight ?? 0) > 0)) continue;
    checked++;
    const hasWork = new Set(course.items.map((i) => i.categoryId));
    for (const w of reported) {
      // A Canvas group that is empty and weighs 0 here is a leftover: its work and weight were filed into
      // the syllabus's categories, so comparing it with Canvas would only repeat what the syllabus replaced.
      if (w.weight === 0 && !hasWork.has(w.id)) continue;
      const diff = Math.abs(w.weight - w.canvasWeight!);
      if (diff < WEIGHT_TOLERANCE) continue;
      findings.push({
        id: `weights:${w.id}`,
        check: "weights",
        severity: weightSeverity(diff),
        courseId: course.id,
        code: course.code,
        color: course.color,
        title: `“${w.name}” is weighted differently than on Canvas`,
        detail: `Canvas weights it ${pts(w.canvasWeight!)}% and the grade here uses ${pts(w.weight)}% (${pts(diff)} points apart). The grade here follows the syllabus, so confirm which one your instructor really uses.`,
        link: { href: `/courses/${course.id}?tab=breakdown`, label: "Check the grade breakdown" },
      });
    }
  }
  return { findings, checked };
}

function outlierFindings(
  courses: readonly StatsCourse[],
  ctx: ScoredItemContext,
): { findings: AuditFinding[]; checked: number } {
  const findings: AuditFinding[] = [];
  let checked = 0;
  for (const course of courses) {
    const items = scoredItems(course, ctx).filter((i) => !i.isExtraCredit);
    if (items.length < OUTLIER_MIN_SCORES) continue;
    const percents = items.map((i) => i.percent);
    const avg = mean(percents)!;
    const sd = stdev(percents);
    if (sd === null || sd <= 0) continue;
    checked++;
    const status = new Map(course.items.map((i) => [i.id, i.status]));
    for (const item of items) {
      const z = (avg - item.percent) / sd;
      if (z <= OUTLIER_SD || avg - item.percent < OUTLIER_MIN_DROP) continue;
      const missing = status.get(item.itemId) === "missing";
      // In words: compared with the rest of your scores in the course, so this score does not pull its own comparison down.
      const others = (avg * items.length - item.percent) / (items.length - 1);
      findings.push({
        id: `outlier:${item.itemId}`,
        check: "outlier",
        severity: outlierSeverity(z),
        courseId: course.id,
        code: course.code,
        color: course.color,
        title: `${item.title} is far below your usual`,
        detail: `You scored ${Math.round(item.percent)}% on this, while your other scores in ${course.code} average ${Math.round(others)}%. ${
          missing
            ? "It is marked missing, so it counts as zero. If you did turn it in, ask for the mark to be fixed."
            : "Look for a typo, a wrong zero or a missing part of the score before deciding it's just a bad day."
        }`,
        link: { href: `/courses/${course.id}?tab=assignments`, label: "Check the assignment" },
      });
    }
  }
  return { findings, checked };
}

/** Courses that have at least one submission time from Canvas. */
function withSubmissionTimes(courses: readonly StatsCourse[]) {
  return courses.filter((c) => c.items.some((i) => i.submittedAt !== null));
}

function latePenaltyFindings(courses: readonly StatsCourse[]): { findings: AuditFinding[]; checked: number } {
  const findings: AuditFinding[] = [];
  const covered = withSubmissionTimes(courses);
  for (const course of covered) {
    for (const item of course.items) {
      if (!item.submittedAt || !item.dueAt || !item.pointsDeducted || item.pointsDeducted <= 0) continue;
      const hoursEarly = (item.dueAt.getTime() - item.submittedAt.getTime()) / HOUR;
      if (hoursEarly < 0) continue; // really late: the penalty is expected
      const share = item.pointsPossible > 0 ? (item.pointsDeducted / item.pointsPossible) * 100 : 0;
      findings.push({
        id: `late-penalty:${item.id}`,
        check: "late-penalty",
        severity: penaltySeverity(share),
        courseId: course.id,
        code: course.code,
        color: course.color,
        title: `${item.title} has a late penalty but was handed in on time`,
        detail: `Canvas took off ${pts(item.pointsDeducted)} ${item.pointsDeducted === 1 ? "point" : "points"}${
          share > 0 ? ` (${pts(share)}% of the assignment)` : ""
        } as a late penalty, yet it was handed in ${
          hoursEarly < 1
            ? "just before"
            : `about ${Math.round(hoursEarly)} ${Math.round(hoursEarly) === 1 ? "hour" : "hours"} before`
        } the deadline. Ask your instructor to look at it, in case the due date or the submission time is wrong.`,
        link: { href: `/courses/${course.id}?tab=assignments`, label: "Check the assignment" },
      });
    }
  }
  return { findings, checked: covered.length };
}

function ungradedFindings(courses: readonly StatsCourse[], now: Date | undefined) {
  const findings: AuditFinding[] = [];
  const covered = now ? withSubmissionTimes(courses) : [];
  for (const course of covered) {
    for (const item of course.items) {
      if (item.status !== "submitted" || !item.submittedAt || item.pointsPossible <= 0) continue;
      const days = (now!.getTime() - item.submittedAt.getTime()) / DAY;
      if (days < UNGRADED_AFTER_DAYS) continue;
      const whole = Math.floor(days);
      findings.push({
        id: `ungraded:${item.id}`,
        check: "ungraded",
        severity: ungradedSeverity(days),
        courseId: course.id,
        code: course.code,
        color: course.color,
        title: `${item.title} still has no grade`,
        detail: `You handed it in ${whole} days ago and it is worth ${pts(item.pointsPossible)} points. It counts for nothing until it is graded, so it's worth asking your instructor where it stands.`,
        link: { href: `/courses/${course.id}?tab=assignments`, label: "Check the assignment" },
      });
    }
  }
  return { findings, checked: covered.length };
}

export function gradebookAudit(courses: readonly StatsCourse[], ctx: ScoredItemContext & { now?: Date }): Audit {
  const w = weightFindings(courses);
  const o = outlierFindings(courses, ctx);
  const l = latePenaltyFindings(courses);
  const u = ungradedFindings(courses, ctx.now);
  const findings = [...w.findings, ...o.findings, ...l.findings, ...u.findings].sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      a.code.localeCompare(b.code) ||
      a.id.localeCompare(b.id),
  );

  const checks: AuditCheck[] = [
    {
      id: "weights",
      label: "Category weights against Canvas",
      ran: w.checked > 0,
      note:
        w.checked > 0
          ? `Compared ${w.checked} course${w.checked === 1 ? "" : "s"} where Canvas weights its groups.`
          : "Canvas isn't weighting any of your courses by group, so there is nothing to compare.",
      findings: w.findings.length,
    },
    {
      id: "outlier",
      label: "Scores far below your average",
      ran: o.checked > 0,
      note:
        o.checked > 0
          ? `Looked at ${o.checked} course${o.checked === 1 ? "" : "s"} with at least ${OUTLIER_MIN_SCORES} scores.`
          : `No course has ${OUTLIER_MIN_SCORES} graded scores yet.`,
      findings: o.findings.length,
    },
    {
      id: "late-penalty",
      label: "Late penalties on work handed in on time",
      ran: l.checked > 0,
      note:
        l.checked > 0
          ? `Looked at ${l.checked} course${l.checked === 1 ? "" : "s"} where Canvas reports when you handed work in.`
          : "Needs the submission times Canvas reports, and none of your work has them yet. They arrive with the next Canvas sync.",
      findings: l.findings.length,
    },
    {
      id: "ungraded",
      label: `Work handed in and still ungraded after ${UNGRADED_AFTER_DAYS} days`,
      ran: u.checked > 0,
      note:
        u.checked > 0
          ? `Looked at ${u.checked} course${u.checked === 1 ? "" : "s"} where Canvas reports when you handed work in.`
          : "Needs the submission times Canvas reports, and none of your work has them yet. They arrive with the next Canvas sync.",
      findings: u.findings.length,
    },
  ];

  const ran = checks.filter((c) => c.ran).length;
  let takeaway: string | null = null;
  if (ran > 0) {
    const high = findings.filter((f) => f.severity === "high").length;
    takeaway =
      findings.length === 0
        ? "Nothing looks off in the checks we can run."
        : `${findings.length} ${findings.length === 1 ? "thing" : "things"} worth a second look${high > 0 ? `, ${high} of them High` : ""}.`;
  }
  return { findings, checks, takeaway };
}
