/**
 * The analyses the pages show, each cached per student and semester (see stats/memo.ts). Every section asks for
 * only the analyses it shows, when it renders, so a page computes nothing it does not draw; and an analysis two
 * pages share (course standing on Home and the Planner, records on Home and Insights…) is worked out once until the
 * data changes. Analyses that read the clock (running grades, GPA by week, the gradebook audit, the exam warning,
 * what is still worth the most) are not here: their sections compute them fresh.
 */

import "server-only";
import { memoStats } from "@/shared/stats/memo";
import type { StatisticsContext } from "@/shared/data/statistics";
import { computeStanding } from "@/features/home/lib/standing";
import { personalRecords } from "@/features/insights/lib/records";
import { submissionTiming } from "@/features/insights/lib/canvas-data";
import { crunchPenalty, examVsHomework, journalInsights, spillover } from "@/features/insights/lib/drivers";
import { scoresByWeekday } from "@/features/insights/lib/weekday";
import { gpaWaterfall, performanceByKind, pointsLost } from "@/features/insights/lib/points-lost";
import { semesterArc } from "@/features/insights/lib/trajectory";
import { improvingOrSlipping } from "@/features/insights/lib/direction";
import { entriesByWeek } from "@/features/journal/lib/journal-view";
import { focusRanking, safetyNets } from "@/features/planner/lib/next";
import { whereHeaded } from "@/features/planner/lib/outlook";

type Ctx = StatisticsContext;

/** The settings every scored-item analysis reads. */
export const scoredOf = (ctx: Ctx) => ({ timeZone: ctx.timeZone, semesterStart: ctx.semesterStart });

export const standingFor = (ctx: Ctx) => memoStats(ctx, "standing", () => computeStanding(ctx.courses, scoredOf(ctx)));
export const recordsFor = (ctx: Ctx) => memoStats(ctx, "records", () => personalRecords(ctx.courses, scoredOf(ctx)));
export const focusFor = (ctx: Ctx) =>
  memoStats(ctx, "focus", () => focusRanking(ctx.courses, ctx.scaleRows, scoredOf(ctx)));
export const safetyNetsFor = (ctx: Ctx) => memoStats(ctx, "safety-nets", () => safetyNets(ctx.courses, scoredOf(ctx)));
export const headedFor = (ctx: Ctx) =>
  memoStats(ctx, "headed", () => whereHeaded(ctx.courses, ctx.scaleRows, scoredOf(ctx)));

export const timingFor = (ctx: Ctx) => memoStats(ctx, "timing", () => submissionTiming(ctx.courses, scoredOf(ctx)));
export const weekdayFor = (ctx: Ctx) => memoStats(ctx, "weekday", () => scoresByWeekday(ctx.courses, scoredOf(ctx)));
export const crunchFor = (ctx: Ctx) =>
  memoStats(ctx, "crunch", () => crunchPenalty(ctx.courses, ctx.examDates, scoredOf(ctx)));
export const spilloverFor = (ctx: Ctx) => memoStats(ctx, "spillover", () => spillover(ctx.courses, scoredOf(ctx)));
export const journalInsightsFor = (ctx: Ctx) =>
  memoStats(ctx, "journal", () => journalInsights(ctx.courses, ctx.journal, scoredOf(ctx)));
export const examVsHomeworkFor = (ctx: Ctx) =>
  memoStats(ctx, "exams-vs-homework", () => examVsHomework(ctx.courses, scoredOf(ctx)));

export const waterfallFor = (ctx: Ctx) =>
  memoStats(ctx, "waterfall", () => gpaWaterfall(ctx.courses, ctx.scaleRows, scoredOf(ctx)));
export const pointsLostFor = (ctx: Ctx) => memoStats(ctx, "points-lost", () => pointsLost(ctx.courses, scoredOf(ctx)));
export const byKindFor = (ctx: Ctx) => memoStats(ctx, "by-kind", () => performanceByKind(ctx.courses, scoredOf(ctx)));

export const arcFor = (ctx: Ctx) => memoStats(ctx, "arc", () => semesterArc(ctx.courses, ctx.examDates, scoredOf(ctx)));
export const directionFor = (ctx: Ctx) =>
  memoStats(ctx, "direction", () => improvingOrSlipping(ctx.courses, scoredOf(ctx)));
export const journalByWeekFor = (ctx: Ctx) =>
  memoStats(ctx, "journal-by-week", () => entriesByWeek(ctx.journal, scoredOf(ctx)));
