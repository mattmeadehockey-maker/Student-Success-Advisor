import { Suspense } from "react";
import { PageHeader } from "@/shared/app-shell/page-header";
import { RouteTabLinks, RouteTabs } from "@/shared/app-shell/route-tabs";
import { INSIGHTS_TABS } from "@/features/insights/routes";
import { StaleGradesNotice } from "@/features/data/canvas/components/grades-notice";

/** Insights: the title and the tab bar over whichever tab is open. */
export default function InsightsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PageHeader title="Insights" />
      <Suspense fallback={null}>
        <StaleGradesNotice />
      </Suspense>
      <Suspense fallback={<RouteTabLinks tabs={INSIGHTS_TABS} ariaLabel="Insights" pathname={null} />}>
        <RouteTabs tabs={INSIGHTS_TABS} ariaLabel="Insights" />
      </Suspense>
      {children}
    </>
  );
}
