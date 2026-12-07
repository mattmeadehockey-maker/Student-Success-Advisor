import { Suspense } from "react";
import { StatBoxSkeleton } from "@/shared/components/stat-box";
import { cn } from "@/shared/lib/utils";
import { getSemesterChoice, statsScopeId } from "@/shared/semester/server";
import { EmptySemester } from "@/shared/semester/empty-semester";
import { getStatisticsContext } from "@/shared/data/statistics";
import { ALL_SEMESTERS } from "@/shared/stats/scope";
import { BoxGrid } from "./box-grid";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * One Insights tab: reads the shared semester choice (a semester id, or "all"), then lays out what `render` returns
 * for it in the stat-box grid. Only the open tab's boxes load.
 */
export function InsightsTab({
  searchParams,
  twoColumns = false,
  plain = false,
  render,
}: {
  searchParams: SearchParams;
  twoColumns?: boolean;
  /** No grid: the caller lays its own list out. */
  plain?: boolean;
  render: (semesterId: string | undefined) => React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        // The tab's grid with its first boxes, so the page keeps its shape while the numbers load.
        <div className={cn("grid gap-4 md:grid-cols-2", !twoColumns && "xl:grid-cols-3")}>
          <StatBoxSkeleton wide />
          <StatBoxSkeleton />
          <StatBoxSkeleton />
        </div>
      }
    >
      <TabBody searchParams={searchParams} twoColumns={twoColumns} plain={plain} render={render} />
    </Suspense>
  );
}

async function TabBody({
  searchParams,
  twoColumns,
  plain,
  render,
}: {
  searchParams: SearchParams;
  twoColumns: boolean;
  plain: boolean;
  render: (semesterId: string | undefined) => React.ReactNode;
}) {
  const semesterId = statsScopeId(await getSemesterChoice(await searchParams));
  if (semesterId !== ALL_SEMESTERS) {
    const ctx = await getStatisticsContext(semesterId);
    if (ctx.courses.length === 0) return <EmptySemester name={ctx.selected?.name ?? null} />;
  }
  if (plain) return <>{render(semesterId)}</>;
  return <BoxGrid twoColumns={twoColumns}>{render(semesterId)}</BoxGrid>;
}
