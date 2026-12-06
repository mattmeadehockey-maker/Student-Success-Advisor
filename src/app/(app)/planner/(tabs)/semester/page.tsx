import type { Metadata } from "next";
import { Suspense } from "react";
import { StatBoxSkeleton } from "@/shared/components/stat-box";
import { FocusOfWeek } from "@/features/planner/components/focus-of-week";
import { SemesterTab } from "@/features/planner/components/semester-tab";
import { PlanStatusBar } from "@/features/planner/components/plan-status-bar";
import { PLAN_BLURB } from "@/features/planner/routes";

export const metadata: Metadata = { title: "This semester" };

/** Planner → This semester (was the Dashboard's "This semester" tab). */
export default function PlanSemesterPage() {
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
      <p className="mb-3 text-sm text-muted-foreground">{PLAN_BLURB.semester}</p>
      <Suspense fallback={<StatBoxSkeleton wide />}>
        <SemesterTab />
      </Suspense>
    </>
  );
}
