/**
 * The fact sheet the Today chat answers from. Pure: the route gathers the data, this turns it into plain text with
 * every number already worked out (grades, what each letter needs, GPA), so the model reads figures instead of doing
 * maths. Journal entries are left out on purpose.
 */

import { computeStanding, type StandingRow } from "@/features/home/lib/standing";
import { effectiveHours } from "@/features/planner/plan/hours";
import { DEFAULT_GRADE_SCALE } from "@/shared/config";
import { computeGpa, honorsStatus, type GradeScaleRow, type HonorLevel } from "@/shared/gpa";
import {
  currentGrade,
  isPassTarget,
  itemShareOfFinal,
  remainingItems,
  requiredAverage,
  whatIf,
  type GradeScaleEntry,
} from "@/shared/grades";
import { courseFullName } from "@/shared/lib/course-name";
import { formatDay, ymdInTz } from "@/shared/lib/dates";
import { toGpaCourse } from "@/shared/stats/gpa-course";
import type { StatsCourse } from "@/shared/stats/types";
import { degreeFactLines } from "@/features/data/degree/summary";
import type { DegreeProgress } from "@/features/data/degree/types";
import { planFactLines } from "@/features/data/degree/plan/facts";
import type { DegreePlan } from "@/features/data/degree/plan/types";

export interface BriefTranscriptTerm {
  name: string;
  rows: { code: string; grade: string | null; credits: number }[];
}

export interface BriefInput {
  firstName: string | null;
  now: Date;
  timeZone: string;
  semesterName: string | null;
  courses: readonly StatsCourse[];
  semesterStart: string | null;
  examKeyDates: readonly { courseId: string; title: string; date: string }[];
  otherSemesters: readonly { name: string; courses: readonly StatsCourse[] }[];
  transcript: readonly BriefTranscriptTerm[];
  cumulativeGpa: number | null;
  cumulativeCredits: number;
  honors: readonly HonorLevel[];
  /** The student's letter cutoffs and GPA points. */
  scaleRows: readonly GradeScaleRow[];
  gradesStale: string | null;
  /** Contacts to share with a student in distress (the owner's text, or the default). */
  supportResources?: string;
  /** The course page the student is on, when they ask from there. */
  focusCourseId?: string | null;
  /** What the student told us about themselves (all optional). */
  profile?: BriefProfile | null;
  /** Their school's dates coming up (registration, add/drop, breaks), from the school library's calendar. */
  schoolDates?: readonly { date: string; endDate: string | null; title: string }[];
  /** Their newest degree progress report (Workday "Academic Progress"), with the day it was uploaded. */
  degree?: { progress: DegreeProgress; readOn: string; plan?: DegreePlan | null } | null;
}

export interface BriefProfile {
  school: string | null;
  major: string | null;
  classYear: string | null;
  expectedGraduation: string | null;
  /** Credits the degree needs, when the student set it. */
  creditsRequired: number | null;
}

/** One line about who the student is; null when they told us nothing. */
export function profileLine(p: BriefProfile | null | undefined): string | null {
  if (!p) return null;
  const parts = [
    p.school && `studies at ${p.school}`,
    p.major && `major or concentration: ${p.major}`,
    p.classYear && `year: ${p.classYear}`,
    p.expectedGraduation && `expects to graduate ${p.expectedGraduation}`,
    p.creditsRequired && `degree needs ${p.creditsRequired} credits`,
  ].filter(Boolean);
  return parts.length ? `About the student: ${parts.join("; ")}.` : null;
}

/** How many graded items per course go into the sheet (the newest). */
const GRADED_SHOWN = 40;
/** How many upcoming items per course. */
const UPCOMING_SHOWN = 25;

const pct = (p: number | null | undefined, digits = 2) =>
  p === null || p === undefined || !Number.isFinite(p) ? "n/a" : `${p.toFixed(digits)}%`;
const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, ""));

function scaleOf(course: StatsCourse): GradeScaleEntry[] {
  return [...(course.input.scale ?? DEFAULT_GRADE_SCALE)].sort((a, b) => b.minPercent - a.minPercent);
}

/** For each letter: what average the rest of the work needs. Skips letters far out of reach below a locked one. */
export function lettersNeeded(course: StatsCourse): string[] {
  const lines: string[] = [];
  if (remainingItems(course.input).length === 0) return lines;
  for (const entry of scaleOf(course)) {
    const r = requiredAverage(course.input, entry.minPercent);
    if (r.status === "locked") {
      lines.push(`${entry.letter} (${pct(entry.minPercent, 0)}+): already locked in`);
      break;
    }
    if (r.status === "impossible") lines.push(`${entry.letter} (${pct(entry.minPercent, 0)}+): out of reach`);
    else
      lines.push(`${entry.letter} (${pct(entry.minPercent, 0)}+): needs ${pct(r.requiredPercent)} average on the rest`);
  }
  return lines;
}

/** The final if every remaining item scores the course's current average. */
export function finalAtCurrentPace(course: StatsCourse): number | null {
  const current = currentGrade(course.input).percent;
  if (current === null) return null;
  const overrides: Record<string, number> = {};
  for (const item of remainingItems(course.input)) overrides[item.id] = (current / 100) * item.pointsPossible;
  return whatIf(course.input, overrides).final.percent;
}

function courseSection(course: StatsCourse, row: StandingRow | undefined, input: BriefInput): string {
  const { now, timeZone } = input;
  const current = currentGrade(course.input);
  const day = (d: Date | null) => (d ? formatDay(ymdInTz(d, timeZone), { month: "short", day: "numeric" }) : "no date");
  const out: string[] = [];
  out.push(`### ${course.code}: ${courseFullName(course)}`);
  out.push(
    [
      `Current grade: ${pct(current.percent)}${current.letter ? ` (${current.letter})` : ""}`,
      `credits: ${course.gradedCredits ?? "not set"}`,
      `goal: ${!course.targetGrade ? "not chosen yet" : isPassTarget(course.targetGrade) ? "Pass" : course.targetGrade}`,
      row ? `status vs goal: ${row.standing}` : null,
    ]
      .filter(Boolean)
      .join("; "),
  );
  if (course.final) out.push(`Final grade on transcript: ${course.final.grade ?? "n/a"}`);
  const pace = finalAtCurrentPace(course);
  if (pace !== null && remainingItems(course.input).length > 0)
    out.push(`Projected final if the current average holds: ${pct(pace)}`);
  if (row) {
    const bits = [
      `${pct(row.gradedShare, 0)} of the final grade is graded`,
      row.pendingShare > 0 ? `${pct(row.pendingShare, 0)} submitted but not graded` : null,
      row.nextLetter && row.gapToNext !== null ? `${num(+row.gapToNext.toFixed(2))} pts below ${row.nextLetter}` : null,
      row.lowerLetter && row.cushion !== null
        ? `${num(+row.cushion.toFixed(2))} pts above dropping to ${row.lowerLetter}`
        : null,
      row.momentum
        ? `trend: ${row.momentum.kind} (recent scores avg ${pct(row.momentum.recent)} vs course avg ${pct(row.momentum.average)})`
        : "trend: too few scores to tell",
      row.consistency ? `scores are ${row.consistency.kind}` : null,
    ].filter(Boolean);
    out.push(bits.join("; "));
  }

  const weights = current.categories.filter((c) => c.weight > 0 || c.possible > 0);
  if (weights.length) {
    out.push("Categories (weight, score so far, dropped):");
    for (const c of weights)
      out.push(
        `- ${c.name}: ${num(c.weight)}% weight, ${pct(c.percent)}${c.droppedItemIds.length ? `, ${c.droppedItemIds.length} dropped` : ""}`,
      );
  }

  const needed = lettersNeeded(course);
  if (needed.length) {
    out.push("What the remaining work needs for each letter (same average on every remaining item):");
    for (const l of needed) out.push(`- ${l}`);
  }

  const dropped = new Set(current.categories.flatMap((c) => c.droppedItemIds));
  const graded = course.items
    .filter((i) => i.score !== null && i.status !== "excused")
    .sort((a, b) => (b.gradedAt ?? b.dueAt ?? new Date(0)).getTime() - (a.gradedAt ?? a.dueAt ?? new Date(0)).getTime())
    .slice(0, GRADED_SHOWN);
  if (graded.length) {
    out.push("Graded work (newest first):");
    for (const i of graded) {
      const p = i.pointsPossible > 0 ? ` (${pct(((i.score ?? 0) / i.pointsPossible) * 100)})` : "";
      const flags = [i.isExtraCredit ? "extra credit" : null, dropped.has(i.id) ? "dropped" : null]
        .filter(Boolean)
        .join(", ");
      out.push(
        `- ${i.title} [${i.categoryName}]: ${num(i.score ?? 0)}/${num(i.pointsPossible)}${p}, ${day(i.dueAt ?? i.gradedAt)}${flags ? `, ${flags}` : ""}`,
      );
    }
  }

  const upcoming = course.items
    .filter((i) => i.score === null && i.status !== "excused")
    .sort((a, b) => (a.dueAt?.getTime() ?? Infinity) - (b.dueAt?.getTime() ?? Infinity))
    .slice(0, UPCOMING_SHOWN);
  if (upcoming.length) {
    out.push("Not graded yet (by due date):");
    for (const i of upcoming) {
      const share = itemShareOfFinal(course.input, i.id);
      const state = i.status === "submitted" ? "submitted" : i.status === "missing" ? "MISSING" : "to do";
      const overdue = i.dueAt && i.dueAt < now && i.status === "upcoming" ? ", past due" : "";
      out.push(
        `- ${i.title} [${i.categoryName}]: due ${day(i.dueAt)}, worth ${pct(share)} of the final grade, ${state}${overdue}`,
      );
    }
  }

  const exams = input.examKeyDates.filter((k) => k.courseId === course.id);
  if (exams.length)
    out.push(
      `Exam dates: ${exams.map((k) => `${k.title} ${formatDay(k.date, { month: "short", day: "numeric" })}`).join(", ")}`,
    );
  return out.join("\n");
}

/**
 * Everything due in the next 14 days (and anything past due), across all courses, soonest first, with a study-hours
 * estimate and the weekly total, so "what should I do first?" and "how busy is my week?" can be answered directly.
 */
function comingUp(input: BriefInput): string[] {
  const { now, timeZone } = input;
  const horizon = now.getTime() + 14 * 86_400_000;
  const rows = input.courses.flatMap((course) =>
    course.items
      .filter((i) => i.score === null && i.status !== "excused" && i.status !== "submitted")
      .filter((i) => i.dueAt && i.dueAt.getTime() <= horizon)
      .map((i) => {
        const share = itemShareOfFinal(course.input, i.id);
        return { course, item: i, share, hours: effectiveHours({ ...i, shareOfFinal: share ?? 0 }) };
      }),
  );
  if (rows.length === 0) return [];
  rows.sort((a, b) => (a.item.dueAt?.getTime() ?? 0) - (b.item.dueAt?.getTime() ?? 0));
  const out = ["", "## Due in the next 14 days (and anything overdue), soonest first"];
  let total = 0;
  for (const r of rows) {
    total += r.hours;
    const due = r.item.dueAt as Date;
    const when = formatDay(ymdInTz(due, timeZone), { weekday: "short", month: "short", day: "numeric" });
    const late = due < now ? ", OVERDUE" : "";
    out.push(
      `- ${r.course.code}: ${r.item.title}, due ${when}${late}, worth ${pct(r.share)} of the final grade, about ${num(r.hours)} h of work`,
    );
  }
  out.push(`Total estimated work in this window: about ${num(total)} hours.`);
  return out;
}

/** The whole fact sheet. */
export function buildBrief(input: BriefInput): string {
  const today = ymdInTz(input.now, input.timeZone);
  const out: string[] = [];
  out.push(`Today is ${formatDay(today, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}.`);
  if (input.firstName) out.push(`Student's first name: ${input.firstName}.`);
  const about = profileLine(input.profile);
  if (about) out.push(about);
  if (input.gradesStale) out.push(`Note: ${input.gradesStale}`);
  const focus = input.focusCourseId ? input.courses.find((c) => c.id === input.focusCourseId) : undefined;
  if (focus)
    out.push(
      `The student is looking at ${focus.code} (${courseFullName(focus)}) right now; questions that don't name a course mean this one.`,
    );

  if (input.supportResources) {
    out.push("");
    out.push("## Support contacts (share these only if the student is in distress; see the care rule)");
    out.push(input.supportResources);
  }

  if (input.schoolDates?.length) {
    out.push("");
    out.push("## School dates coming up (from the school's academic calendar)");
    for (const d of input.schoolDates)
      out.push(
        `- ${formatDay(d.date, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}${
          d.endDate ? ` to ${formatDay(d.endDate, { month: "short", day: "numeric" })}` : ""
        }: ${d.title}`,
      );
  }

  const semGpa = computeGpa(input.courses.map(toGpaCourse), input.scaleRows);
  out.push("");
  out.push("## GPA");
  out.push(
    `This semester (${input.semesterName ?? "current"}), at today's letters: ${semGpa.gpa?.toFixed(2) ?? "n/a"} over ${num(semGpa.credits)} credits.`,
  );
  out.push(
    `Cumulative GPA including this semester at today's letters: ${input.cumulativeGpa?.toFixed(2) ?? "n/a"} over ${num(input.cumulativeCredits)} credits.`,
  );
  const honors = honorsStatus(input.cumulativeGpa, input.honors);
  out.push(
    input.honors.length === 0
      ? "Honors: the student's school has no honors levels set up."
      : `Honors (cutoffs ${input.honors.map((h) => `${h.label} ${h.minGpa.toFixed(2)}`).join(", ")}): ${
          honors.earned ? `currently at ${honors.earned.label}` : "below the lowest level"
        }${honors.next && input.cumulativeGpa !== null ? `; next is ${honors.next.label}, ${(honors.next.minGpa - input.cumulativeGpa).toFixed(2)} GPA points away` : ""}.`,
  );

  out.push("");
  out.push(`## This semester: ${input.semesterName ?? "current"}`);
  if (input.courses.length === 0) out.push("No courses yet.");
  const standing = computeStanding(input.courses, { timeZone: input.timeZone, semesterStart: input.semesterStart });
  out.push(...comingUp(input));
  for (const course of input.courses) {
    out.push("");
    out.push(
      courseSection(
        course,
        standing.rows.find((r) => r.courseId === course.id),
        input,
      ),
    );
  }

  if (input.otherSemesters.length) {
    out.push("");
    out.push("## Other semesters in the app");
    for (const s of input.otherSemesters) {
      const gpa = computeGpa(s.courses.map(toGpaCourse), input.scaleRows);
      out.push(`### ${s.name} (GPA ${gpa.gpa?.toFixed(2) ?? "n/a"})`);
      for (const c of s.courses) {
        const g = currentGrade(c.input);
        const letter = c.final?.grade ?? g.letter ?? "n/a";
        out.push(`- ${c.code} ${courseFullName(c)}: ${letter} (${pct(g.percent)}), ${c.gradedCredits ?? "?"} credits`);
      }
    }
  }

  if (input.degree) {
    out.push("");
    out.push(...degreeFactLines(input.degree.progress, input.degree.readOn));
    if (input.degree.plan) {
      out.push("");
      out.push(...planFactLines(input.degree.progress, input.degree.plan));
    }
  }

  if (input.transcript.length) {
    out.push("");
    out.push("## Transcript (earlier terms)");
    for (const t of input.transcript) {
      out.push(`### ${t.name}`);
      for (const r of t.rows) out.push(`- ${r.code}: ${r.grade ?? "no grade"}, ${num(r.credits)} credits`);
    }
  }
  return out.join("\n");
}
