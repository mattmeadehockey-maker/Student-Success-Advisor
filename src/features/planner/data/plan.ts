/**
 * Server-side loaders for Plan. They read through the Statistics loader (same student scoping, same semester) and
 * hand the data to the pure engine in src/lib/plan-advice. The page shows the saved snapshot; when it is out of
 * date, the old plan stays on screen while the page asks for an update (see PlanStatus). `cache` lets the status
 * line, the Focus line and the tabs share one load per request.
 */

import "server-only";
import { cache } from "react";
import { getCurrentStudent } from "@/shared/data/courses";
import { getStatisticsContext } from "@/shared/data/statistics";
import { formatTime, ymdInTz } from "@/shared/lib/dates";
import { db } from "@/shared/db/client";
import { earlyNote, earlyState } from "@/features/planner/plan-advice/early";
import { buildPlan } from "@/features/planner/plan-advice/build";
import { nextRefreshAt, stateKey, triggerStateOf } from "@/features/planner/plan-advice/refresh";
import type { PlanInputs } from "@/features/planner/plan-advice/signals";
import { isStale, loadSavedPlan } from "@/features/planner/plan-advice/snapshots";
import { recapLines, scorecard, weekRecap, type Scorecard, type WeekRecap } from "@/features/planner/plan-advice/recap";
import {
  feedbackStates,
  listFeedback,
  recentNotUsefulKeys,
  type FeedbackState,
} from "@/features/planner/plan-advice/store";
import type { PlanResult } from "@/features/planner/plan-advice/types";

/** The student and the engine's inputs for the current semester. */
export const getPlanInputs = cache(async () => {
  const student = await getCurrentStudent();
  const ctx = await getStatisticsContext(undefined);
  const now = new Date();
  const inputs: PlanInputs = {
    now,
    today: ymdInTz(now, ctx.timeZone),
    timeZone: ctx.timeZone,
    courses: ctx.courses,
    semesterStart: ctx.semesterStart,
    scaleRows: ctx.scaleRows,
    examDates: ctx.examDates,
    examKeyDates: ctx.examKeyDates,
    journal: ctx.journal,
    // The student's list runs newest first, so the first of the other semesters is the one before this.
    previous: ctx.otherSemesters[0]
      ? {
          name: ctx.otherSemesters[0].name,
          courses: ctx.otherSemesters[0].courses,
          semesterStart: ctx.otherSemesters[0].semesterStart,
        }
      : null,
  };
  return { student, ctx, inputs };
});

export interface PlanView {
  /** "YYYY-MM-DD" in the student's time zone. */
  today: string;
  timeZone: string;
  /** This semester's courses, for the Add-to-tasks preview. */
  courses: { id: string; code: string; color: string }[];
  plan: PlanResult;
  /** Why some advice is "Limited data" (early in the semester or few grades), or null. */
  earlyNote: string | null;
  /** Last week in numbers, with sentences for the collapsed recap on This week. */
  recap: { summary: WeekRecap; lines: string[] };
  /** How many recommendations were followed; null until there are enough to mean something. */
  scorecard: Scorecard | null;
  /** What the student did with each recommendation, by key. */
  marks: Record<string, FeedbackState>;
  /** "Dec 4, 2:15 PM", or null when no plan has been saved yet. */
  updatedLabel: string | null;
  /** The saved plan is out of date (or there is none): the page should ask for an update. */
  stale: boolean;
  /** Changes whenever the data the plan depends on changes; the page tries once per value. */
  staleKey: string;
  /** When the Refresh button can be used again ("3:15 PM"), or null when it can be used now. */
  refreshAvailable: string | null;
}

const when = (d: Date, tz: string) =>
  `${new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric" }).format(d)}, ${formatTime(d, tz)}`;

export const getPlanView = cache(async (): Promise<PlanView> => {
  const { student, ctx, inputs } = await getPlanInputs();
  const { now } = inputs;
  const saved = loadSavedPlan(db, student.id);
  const skip = recentNotUsefulKeys(db, student.id, now);

  let plan: PlanResult;
  if (saved) {
    const keep = (cards: PlanResult["week"]) => cards.filter((c) => !skip.has(c.key));
    const week = keep(saved.plan.week);
    plan = {
      ...saved.plan,
      week,
      month: keep(saved.plan.month),
      semester: keep(saved.plan.semester),
      // The saved focus is about the first card; if that card was hidden since, base it on the new first one.
      focus:
        week[0]?.key === saved.plan.week[0]?.key ? saved.plan.focus : week[0] ? `This week, ${week[0].focus}.` : null,
    };
  } else {
    const { signals: _signals, ...template } = buildPlan(inputs, skip);
    void _signals;
    plan = template;
  }

  const marks = feedbackStates(db, student.id);
  const summary = weekRecap(inputs.courses, {
    today: inputs.today,
    timeZone: inputs.timeZone,
    semesterStart: inputs.semesterStart,
    followedAt: listFeedback(db, student.id)
      .filter((f) => f.status === "done")
      .map((f) => f.updatedAt),
  });

  const wait = saved ? nextRefreshAt(saved.generatedAt, now) : null;
  return {
    today: inputs.today,
    timeZone: ctx.timeZone,
    courses: ctx.courses.map((c) => ({ id: c.id, code: c.code, color: c.color })),
    plan,
    earlyNote: earlyNote(earlyState(inputs)),
    recap: { summary, lines: recapLines(summary) },
    scorecard: scorecard([...marks.values()]),
    marks: Object.fromEntries(marks),
    updatedLabel: saved ? when(saved.generatedAt, ctx.timeZone) : null,
    stale: isStale(saved, inputs),
    staleKey: stateKey(triggerStateOf(inputs)),
    refreshAvailable: wait ? formatTime(wait, ctx.timeZone) : null,
  };
});
