import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { AuditSection } from "@/components/statistics/audit-section";
import { DriversSection } from "@/components/statistics/drivers-section";
import { HeadlineSection, HeadlineSkeleton } from "@/components/statistics/headline-section";
import { HowYouGotHere } from "@/components/statistics/how-you-got-here";
import { JournalSection } from "@/components/statistics/journal-section";
import { LeaksSection } from "@/components/statistics/leaks-section";
import { NextSection } from "@/components/statistics/next-section";
import { RecordsSection } from "@/components/statistics/records-section";
import { StandingSection } from "@/components/statistics/standing-section";
import { STATISTICS_DESCRIPTION, StatsHeader } from "@/components/statistics/stats-header";
import { StatsTabBar } from "@/components/statistics/stats-tab-bar";
import { StatsTabs } from "@/components/statistics/stats-tabs";
import { BoxGrid, TabPanel } from "@/components/statistics/tab-panel";
import { tabFromParam } from "@/components/statistics/tabs";

export const metadata: Metadata = { title: "Statistics" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function StatisticsPage({ searchParams }: PageProps<"/statistics">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Statistics" description={STATISTICS_DESCRIPTION} />
          <p className="text-sm text-muted-foreground">Loading your statistics…</p>
        </>
      }
    >
      <StatisticsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function StatisticsContent({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const semesterId = typeof sp.semester === "string" ? sp.semester : undefined;
  const tab = tabFromParam(sp.tab);
  return (
    <>
      <Suspense fallback={<PageHeader title="Statistics" description={STATISTICS_DESCRIPTION} />}>
        <StatsHeader semesterId={semesterId} />
      </Suspense>
      <Suspense fallback={<StatsTabs active={tab.id} />}>
        <StatsTabBar active={tab.id} semesterId={semesterId} />
      </Suspense>
      <TabPanel tab={tab}>{bodyFor(tab.id, semesterId)}</TabPanel>
    </>
  );
}

/** Only the open tab's content is rendered, so only its data loads. */
function bodyFor(tab: string, semesterId: string | undefined): React.ReactNode {
  switch (tab) {
    case "standing":
      return (
        <BoxGrid>
          <StandingSection semesterId={semesterId} />
        </BoxGrid>
      );
    case "trends":
      return (
        <BoxGrid>
          <HowYouGotHere semesterId={semesterId} />
        </BoxGrid>
      );
    case "patterns":
      return (
        <BoxGrid>
          <DriversSection semesterId={semesterId} />
        </BoxGrid>
      );
    case "lost-points":
      return (
        <BoxGrid>
          <LeaksSection semesterId={semesterId} />
        </BoxGrid>
      );
    case "targets":
      return (
        <BoxGrid>
          <NextSection semesterId={semesterId} />
        </BoxGrid>
      );
    case "errors":
      return (
        <BoxGrid>
          <AuditSection semesterId={semesterId} />
        </BoxGrid>
      );
    case "journal":
      return (
        <BoxGrid>
          <JournalSection semesterId={semesterId} />
        </BoxGrid>
      );
    default:
      return (
        <div className="space-y-4">
          <Suspense fallback={<HeadlineSkeleton />}>
            <HeadlineSection semesterId={semesterId} />
          </Suspense>
          <BoxGrid>
            <RecordsSection semesterId={semesterId} />
          </BoxGrid>
        </div>
      );
  }
}
