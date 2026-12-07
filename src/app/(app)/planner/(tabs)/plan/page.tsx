import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { StatBoxSkeleton } from "@/shared/components/stat-box";
import { getStatisticsContext } from "@/shared/data/statistics";
import { getSemesterChoice } from "@/shared/semester/server";
import { singleSemesterId } from "@/shared/semester/choice";
import { SectionHeader } from "@/shared/components/section-header";
import { cn } from "@/shared/lib/utils";
import { FocusOfWeek } from "@/features/planner/components/focus-of-week";
import { GpaPath } from "@/features/planner/components/gpa-path";
import { MonthTab } from "@/features/planner/components/month-tab";
import { NextSection } from "@/features/planner/components/next-section";
import { PlanStatusBar } from "@/features/planner/components/plan-status-bar";
import { SemesterTab } from "@/features/planner/components/semester-tab";
import { WeekTab } from "@/features/planner/components/week-tab";
import { OverviewExtras } from "@/features/home/components/headline-section";
import { BoxGrid } from "@/features/insights/components/box-grid";
import { PLAN_VIEWS, planViewOf } from "@/features/planner/routes";

export const metadata: Metadata = { title: "Plan" };

/**
 * Planner → Plan: one page for the week, the month and the semester (pick with the switch). The focus of the week and
 * the plan's update bar show once above the switch. The semester view also holds the focus ranking, the safety nets,
 * what is still worth the most and the GPA path calculator (nothing typed there is saved).
 */
export default function PlanPage({ searchParams }: PageProps<"/planner/plan">) {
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
      <Suspense fallback={<StatBoxSkeleton wide />}>
        <PlanBody searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function PlanBody({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const view = planViewOf(sp.view);
  const current = PLAN_VIEWS.find((v) => v.id === view)!;
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        <nav className="inline-flex rounded-lg border p-0.5 text-sm" aria-label="Plan view">
          {PLAN_VIEWS.map((v) => (
            <Link
              key={v.id}
              href={`/planner/plan?view=${v.id}`}
              aria-current={view === v.id ? "page" : undefined}
              className={cn(
                "rounded-md px-3 py-1 text-muted-foreground hover:text-foreground",
                view === v.id && "bg-muted text-foreground",
              )}
            >
              {v.label}
            </Link>
          ))}
        </nav>
        <p className="text-sm text-muted-foreground">{current.blurb}</p>
      </div>
      {view === "week" && <WeekTab />}
      {view === "month" && <MonthTab />}
      {view === "semester" && (
        <>
          <SemesterTab />
          <Suspense fallback={<StatBoxSkeleton wide />}>
            <SemesterFocus searchParams={searchParams} />
          </Suspense>
        </>
      )}
    </>
  );
}

async function SemesterFocus({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const semesterId = singleSemesterId(await getSemesterChoice(await searchParams));
  const ctx = await getStatisticsContext(semesterId);
  if (ctx.courses.length === 0) return null;
  const top = Math.max(...ctx.scaleRows.map((r) => r.points), 0) || 4;
  return (
    <div className="mt-4 space-y-4">
      <BoxGrid>
        <NextSection semesterId={semesterId} />
      </BoxGrid>
      <OverviewExtras semesterId={semesterId} />
      <section id="gpa-goal" aria-labelledby="gpa-goal-title" className="ui-box">
        <SectionHeader
          id="gpa-goal-title"
          title="Path to your GPA target"
          description="The GPA you would need to average over your remaining credits to reach a target cumulative GPA."
        />
        <div className="text-sm">
          <GpaPath base={ctx.cumulative} top={top} />
        </div>
      </section>
    </div>
  );
}
