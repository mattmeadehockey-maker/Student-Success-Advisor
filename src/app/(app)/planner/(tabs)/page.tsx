import type { Metadata } from "next";
import { Suspense } from "react";
import { StatBoxSkeleton } from "@/shared/components/stat-box";
import { getStatisticsContext } from "@/shared/data/statistics";
import { getSemesterChoice } from "@/shared/semester/server";
import { singleSemesterId } from "@/shared/semester/choice";
import { EmptySemester } from "@/shared/semester/empty-semester";
import { OverviewExtras } from "@/features/home/components/headline-section";
import { GpaPath } from "@/features/planner/components/gpa-path";
import { NextSection } from "@/features/planner/components/next-section";
import { BoxGrid } from "@/features/insights/components/box-grid";

export const metadata: Metadata = { title: "Planner" };

/**
 * Planner → Focus: the focus ranking (with each course's possible GPA gain or loss: the GPA sensitivity), dropped
 * scores (safety nets), what's still worth the most, where you're headed, and the cumulative GPA path calculator
 * (nothing typed there is saved).
 */
export default function PlannerFocusPage({ searchParams }: PageProps<"/planner">) {
  return (
    <Suspense fallback={<StatBoxSkeleton wide />}>
      <FocusContent searchParams={searchParams} />
    </Suspense>
  );
}

async function FocusContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const semesterId = singleSemesterId(await getSemesterChoice(await searchParams));
  const ctx = await getStatisticsContext(semesterId);
  const top = Math.max(...ctx.scaleRows.map((r) => r.points), 0) || 4;
  if (ctx.courses.length === 0) return <EmptySemester name={ctx.selected?.name ?? null} />;
  return (
    <div className="space-y-4">
      <BoxGrid>
        <NextSection semesterId={semesterId} />
      </BoxGrid>
      <OverviewExtras semesterId={semesterId} />
      <section id="gpa-goal" aria-labelledby="gpa-goal-title" className="scroll-mt-16 rounded-md border bg-card p-4">
        <h2 id="gpa-goal-title" className="text-sm font-bold">
          Path to your GPA target
        </h2>
        <p className="mb-3 text-xs text-muted-foreground">
          The semester GPA you would need to reach a target cumulative GPA.
        </p>
        <div className="text-sm">
          <GpaPath base={ctx.cumulative} top={top} />
        </div>
      </section>
    </div>
  );
}
