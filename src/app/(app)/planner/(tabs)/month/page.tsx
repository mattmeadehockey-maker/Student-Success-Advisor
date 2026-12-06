import type { Metadata } from "next";
import { Suspense } from "react";
import { StatBoxSkeleton } from "@/shared/components/stat-box";
import { FocusOfWeek } from "@/features/planner/components/focus-of-week";
import { MonthTab } from "@/features/planner/components/month-tab";
import { PlanStatusBar } from "@/features/planner/components/plan-status-bar";
import { PLAN_BLURB } from "@/features/planner/routes";

export const metadata: Metadata = { title: "This month" };

/** Planner → This month (was the Dashboard's "This month" tab). */
export default function PlanMonthPage() {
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
      <p className="mb-3 text-sm text-muted-foreground">{PLAN_BLURB.month}</p>
      <Suspense fallback={<StatBoxSkeleton wide />}>
        <MonthTab />
      </Suspense>
    </>
  );
}
