import { Suspense } from "react";
import { StatBoxSkeleton } from "@/shared/components/stat-box";
import { getSemesterChoice, statsScopeId } from "@/shared/semester/server";
import { BoxGrid } from "./box-grid";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * One Insights tab: reads the shared semester choice (a semester id, or "all"), then lays out what `render` returns
 * for it in the stat-box grid. Only the open tab's boxes load.
 */
export function InsightsTab({
  searchParams,
  twoColumns = false,
  render,
}: {
  searchParams: SearchParams;
  twoColumns?: boolean;
  render: (semesterId: string | undefined) => React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="grid gap-4">
          <StatBoxSkeleton wide />
        </div>
      }
    >
      <TabBody searchParams={searchParams} twoColumns={twoColumns} render={render} />
    </Suspense>
  );
}

async function TabBody({
  searchParams,
  twoColumns,
  render,
}: {
  searchParams: SearchParams;
  twoColumns: boolean;
  render: (semesterId: string | undefined) => React.ReactNode;
}) {
  const semesterId = statsScopeId(await getSemesterChoice(await searchParams));
  return <BoxGrid twoColumns={twoColumns}>{render(semesterId)}</BoxGrid>;
}
