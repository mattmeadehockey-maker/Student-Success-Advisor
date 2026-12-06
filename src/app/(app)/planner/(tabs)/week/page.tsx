import type { Metadata } from "next";
import { Suspense } from "react";
import { StatBoxSkeleton } from "@/shared/components/stat-box";
import { FocusOfWeek } from "@/features/planner/components/focus-of-week";
import { WeekTab } from "@/features/planner/components/week-tab";
import { PlanStatusBar } from "@/features/planner/components/plan-status-bar";
import { PLAN_BLURB } from "@/features/planner/routes";

export const metadata: Metadata = { title: "This week" };

/** Planner → This week (was the Dashboard's "This week" tab). */
export default function PlanWeekPage() {
  return (
    <>
      <Suspense fallback={<div className="mb-3 h-6" />}>
        <PlanStatusBar />
      </Suspense>
      <Suspense
        fallback={<div className="mb-4 h-20 animate-pulse rounded-md bg-muted" role="status" aria-label="Loading" />}
      >
        <FocusOfWeek />
      </Suspense>
      <p className="mb-3 text-sm text-muted-foreground">{PLAN_BLURB.week}</p>
      <Suspense fallback={<StatBoxSkeleton wide />}>
        <WeekTab />
      </Suspense>
    </>
  );
}
