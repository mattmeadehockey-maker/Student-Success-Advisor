/**
 * The analyses the pages show, each cached per student and semester (see stats/memo.ts). Every section asks for
 * only the analyses it shows, when it renders, so a page computes nothing it does not draw; and an analysis two
 * sections share is worked out once until the data changes. Analyses that read the clock are not here: their
 * sections compute them fresh.
 */

import "server-only";
import { memoStats } from "@/shared/stats/memo";
import type { StatisticsContext } from "@/shared/data/statistics";
import { scoreByMonth, submissionTiming } from "@/features/insights/lib/canvas-data";
import { crunchWeeks } from "@/features/insights/lib/crunch";
import { performanceByKind } from "@/features/insights/lib/points-lost";

type Ctx = StatisticsContext;

/** The settings every scored-item analysis reads. */
export const scoredOf = (ctx: Ctx) => ({ timeZone: ctx.timeZone, semesterStart: ctx.semesterStart });

export const timingFor = (ctx: Ctx) => memoStats(ctx, "timing", () => submissionTiming(ctx.courses, scoredOf(ctx)));
export const monthsFor = (ctx: Ctx) => memoStats(ctx, "by-month", () => scoreByMonth(ctx.courses, scoredOf(ctx)));
export const byKindFor = (ctx: Ctx) => memoStats(ctx, "by-kind", () => performanceByKind(ctx.courses, scoredOf(ctx)));
export const crunchFor = (ctx: Ctx) => memoStats(ctx, "crunch", () => crunchWeeks(ctx.courses, scoredOf(ctx)));
