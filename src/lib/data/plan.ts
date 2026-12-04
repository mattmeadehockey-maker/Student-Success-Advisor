/**
 * Server-side loader for Plan. It reads through the Statistics loader (same student scoping, same semester) and
 * hands the data to the pure engine in src/lib/plan-advice. `cache` lets the Focus line and the tabs share one
 * plan per request.
 */

import "server-only";
import { cache } from "react";
import { getCurrentStudent } from "@/lib/data/courses";
import { getStatisticsContext } from "@/lib/data/statistics";
import { ymdInTz } from "@/lib/dates";
import { db } from "@/lib/db/client";
import { buildPlan } from "@/lib/plan-advice/build";
import type { PlanResult } from "@/lib/plan-advice/types";
import { feedbackStates, recentNotUsefulKeys, type FeedbackState } from "@/lib/plan-advice/store";

export interface PlanView {
  now: Date;
  /** "YYYY-MM-DD" in the student's time zone. */
  today: string;
  timeZone: string;
  /** This semester's courses, for the Add-to-tasks preview. */
  courses: { id: string; code: string; color: string }[];
  plan: PlanResult;
  /** What the student did with each recommendation, by key. */
  marks: Record<string, FeedbackState>;
}

export const getPlanView = cache(async (): Promise<PlanView> => {
  const student = await getCurrentStudent();
  const ctx = await getStatisticsContext(undefined);
  const now = new Date();
  const today = ymdInTz(now, ctx.timeZone);
  const built = buildPlan(
    {
      now,
      today,
      timeZone: ctx.timeZone,
      courses: ctx.courses,
      semesterStart: ctx.semesterStart,
      scaleRows: ctx.scaleRows,
      examDates: ctx.examDates,
      examKeyDates: ctx.examKeyDates,
      journal: ctx.journal,
    },
    recentNotUsefulKeys(db, student.id, now),
  );
  const plan: PlanView["plan"] = {
    week: built.week,
    month: built.month,
    semester: built.semester,
    examPrep: built.examPrep,
    classTargets: built.classTargets,
    focus: built.focus,
  };
  return {
    now,
    today,
    timeZone: ctx.timeZone,
    courses: ctx.courses.map((c) => ({ id: c.id, code: c.code, color: c.color })),
    plan,
    marks: Object.fromEntries(feedbackStates(db, student.id)),
  };
});
