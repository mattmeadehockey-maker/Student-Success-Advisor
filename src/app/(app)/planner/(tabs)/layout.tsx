import { Suspense } from "react";
import { PageHeader } from "@/shared/app-shell/page-header";
import { RouteTabLinks, RouteTabs } from "@/shared/app-shell/route-tabs";
import { PLANNER_TABS } from "@/features/planner/routes";

/** Planner: the title and the tab bar over whichever tab is open. */
export default function PlannerLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PageHeader title="Planner" />
      <Suspense fallback={<RouteTabLinks tabs={PLANNER_TABS} ariaLabel="Planner" pathname={null} />}>
        <RouteTabs tabs={PLANNER_TABS} ariaLabel="Planner" />
      </Suspense>
      {children}
    </>
  );
}
