/** Check-ins: after time away, at the start of a semester, and when one wraps up. */

import { buildDigest } from "@/shared/digest/digest";
import { studentScale } from "@/shared/data/gpa-store";
import { computeGpa, type GpaCourse } from "@/shared/gpa";
import { semesterEnd } from "@/features/notifications/due";
import { dayKeyIn } from "../compose";
import { renderSemesterRecap, renderSemesterStart, renderWinback } from "../emails";
import type { Detector } from "../types";

const DAY = 24 * 60 * 60_000;

/** 14 to 60 days since their last visit, with something new to show. Two tiers per absence (14 and 30 days). */
export const winbackDetector: Detector = (ctx) => {
  if (!ctx.lastActiveAt) return [];
  const away = (ctx.now.getTime() - ctx.lastActiveAt.getTime()) / DAY;
  if (away < 14 || away > 60) return [];
  const tier = away >= 30 ? 30 : 14;
  const digest = buildDigest({
    now: ctx.now,
    timeZone: ctx.timeZone,
    courses: ctx.data().digestCourses,
    since: ctx.lastActiveAt,
    before: null,
  });
  if (digest.due.length === 0 && digest.posted.length === 0) return [];
  return [
    {
      kind: "winback",
      dedupeKey: `winback:${ctx.studentId}:${tier}:${dayKeyIn(ctx.lastActiveAt, ctx.timeZone)}`,
      facts: [`${digest.posted.length} new scores`, `${digest.due.length} due this week`],
      build: (b) => renderWinback(b, { digest, daysAway: Math.floor(away) }),
    },
  ];
};

/** The new-term window by calendar: late August to mid September (fall), early January to early February (spring). */
export function termStartingNow(local: string): string | null {
  const [y, m, d] = local.split("-").map(Number);
  if (m === 1 || (m === 2 && d <= 5)) return `Spring ${y}`;
  if ((m === 8 && d >= 15) || (m === 9 && d <= 15)) return `Fall ${y}`;
  return null;
}

/** A returning student with courses from before, and nothing set up for the term that's just starting. */
export const semesterStartDetector: Detector = (ctx) => {
  const today = dayKeyIn(ctx.now, ctx.timeZone);
  const term = termStartingNow(today);
  if (!term) return [];
  const courses = ctx.data().courses;
  if (courses.length === 0) return [];
  const recent = new Date(ctx.now.getTime() - 45 * DAY).toISOString().slice(0, 10);
  if (courses.some((c) => c.termStartDate >= recent)) return [];
  return [
    {
      kind: "semester_start",
      dedupeKey: `semester_start:${ctx.studentId}:${term.replace(" ", "-")}`,
      facts: [`${term} is starting`],
      build: (b) => renderSemesterStart(b, { term }),
    },
  ];
};

/** A semester ended a week to six weeks ago and its courses have grades. */
export const semesterRecapDetector: Detector = (ctx) => {
  const data = ctx.data();
  const ended = data.semesters
    .map((s) => ({ s, end: semesterEnd(s) }))
    .filter((x): x is { s: (typeof data.semesters)[number]; end: Date } => {
      if (!x.end) return false;
      const since = (ctx.now.getTime() - x.end.getTime()) / DAY;
      return since >= 7 && since <= 45;
    })
    .sort((a, b) => b.end.getTime() - a.end.getTime())[0];
  if (!ended) return [];
  const mine = data.courses.filter((c) => c.semesterId === ended.s.id);
  const graded = mine.filter((c) => c.letter);
  if (graded.length === 0) return [];
  const gpaCourses: GpaCourse[] = mine.map((c) => ({
    id: c.id,
    code: c.code,
    targetGrade: c.targetGrade,
    gradedCredits: c.gradedCredits,
    letter: c.letter,
  }));
  const gpa = computeGpa(gpaCourses, studentScale(ctx.db, ctx.studentId));
  const best = graded.filter((c) => c.percent !== null).sort((a, b) => (b.percent ?? 0) - (a.percent ?? 0))[0];
  return [
    {
      kind: "semester_recap",
      dedupeKey: `semester_recap:${ctx.studentId}:${ended.s.id}`,
      facts: [`${ended.s.name} wrapped up`, gpa.gpa !== null ? `GPA ${gpa.gpa.toFixed(2)}` : "no GPA"],
      build: (b) =>
        renderSemesterRecap(b, {
          name: ended.s.name,
          gpa: gpa.gpa,
          best: best ? { code: best.code, letter: best.letter! } : null,
          courses: mine.length,
          credits: gpa.credits,
        }),
    },
  ];
};
