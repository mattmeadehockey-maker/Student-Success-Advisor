import type { Metadata } from "next";
import { ChevronRight } from "lucide-react";
import { Suspense } from "react";
import { PageHeader } from "@/shared/app-shell/page-header";
import { StatBoxSkeleton } from "@/shared/components/stat-box";
import { getStatisticsContext } from "@/shared/data/statistics";
import { getSemesterChoice } from "@/shared/semester/server";
import { singleSemesterId } from "@/shared/semester/choice";
import { SectionHeader } from "@/shared/components/section-header";
import { GpaPath } from "@/features/planner/components/gpa-path";
import { NextSection } from "@/features/planner/components/next-section";
import { PlanHeader } from "@/features/planner/components/plan-header";
import { SemesterTab } from "@/features/planner/components/semester-tab";
import { WeekTab } from "@/features/planner/components/week-tab";
import { OverviewExtras } from "@/features/home/components/headline-section";
import { BoxGrid } from "@/features/insights/components/box-grid";
import { planViewOf } from "@/features/planner/routes";

export const metadata: Metadata = { title: "Plan" };

/**
 * Planner → Plan: one page for the week, the month and the semester (pick with the switch). The focus of the week and
 * the plan's update bar show once above the switch. The semester view also holds the focus ranking, the safety nets,
 * what is still worth the most and the GPA path calculator (nothing typed there is saved).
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
    <details className="group mt-3 rounded-md border bg-card">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm font-bold [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
        More detail
        <span className="text-xs font-normal text-muted-foreground">
          Focus ranking, what is still worth the most, GPA path
        </span>
      </summary>
      <div className="space-y-4 border-t p-3">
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
    </details>
  );
}
