import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/shared/app-shell/page-header";
import { StatBoxSkeleton } from "@/shared/components/stat-box";
import { getStatisticsContext } from "@/shared/data/statistics";
import { getSemesterChoice } from "@/shared/semester/server";
import { singleSemesterId } from "@/shared/semester/choice";
import { SectionHeader } from "@/shared/components/section-header";
import { GpaPath } from "@/features/planner/components/gpa-path";
import { PlanHeader } from "@/features/planner/components/plan-header";
import { SemesterTab } from "@/features/planner/components/semester-tab";
import { WeekTab } from "@/features/planner/components/week-tab";
import { planViewOf } from "@/features/planner/routes";

export const metadata: Metadata = { title: "Plan" };

/**
 * Planner → Plan: one page for the week, the month and the semester (pick with the switch). The focus of the week and
 * the plan's update bar show once above the switch. The semester view also holds the GPA path calculator (nothing typed
 * there is saved).
 */
export default function PlanPage({ searchParams }: PageProps<"/planner/plan">) {
  return (
    <>
      <PageHeader title="Plan" />
      <Suspense fallback={<StatBoxSkeleton wide />}>
        <PlanBody searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function PlanBody({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const view = planViewOf(sp.view);
  return (
    <>
      <Suspense
        fallback={<div className="mb-3 h-14 animate-pulse rounded-md bg-muted" role="status" aria-label="Loading" />}
      >
        <PlanHeader view={view} />
      </Suspense>
      {view === "week" && <WeekTab />}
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
    <section id="gpa-goal" aria-labelledby="gpa-goal-title" className="ui-box mt-3">
      <SectionHeader
        id="gpa-goal-title"
        title="Path to your GPA goal"
        description="The GPA you would need to average over your remaining credits to reach a cumulative GPA goal."
      />
      <div className="text-sm">
        <GpaPath base={ctx.cumulative} top={top} />
      </div>
    </section>
  );
}
