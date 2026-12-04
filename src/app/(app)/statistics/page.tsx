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
import { SectionFrame } from "@/components/statistics/section-frame";
import { SectionMenu } from "@/components/statistics/section-menu";
import { STATS_SECTIONS } from "@/components/statistics/sections";
import { StandingSection } from "@/components/statistics/standing-section";
import { STATISTICS_DESCRIPTION, StatsHeader } from "@/components/statistics/stats-header";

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
  return (
    <>
      <Suspense fallback={<PageHeader title="Statistics" description={STATISTICS_DESCRIPTION} />}>
        <StatsHeader semesterId={semesterId} />
      </Suspense>
      <div className="flex gap-6 max-md:flex-col">
        <SectionMenu />
        <div className="min-w-0 flex-1 space-y-8">
          <Suspense fallback={<HeadlineSkeleton />}>
            <HeadlineSection semesterId={semesterId} />
          </Suspense>
          {STATS_SECTIONS.map((section) => (
            <SectionFrame key={section.id} section={section} semesterId={semesterId}>
              {bodyFor(section.id, semesterId)}
            </SectionFrame>
          ))}
        </div>
      </div>
    </>
  );
}

/** The built sections; the rest return nothing, so their placeholder shows until their phase. */
function bodyFor(id: string, semesterId: string | undefined): React.ReactNode {
  if (id === "where-you-stand") return <StandingSection semesterId={semesterId} />;
  if (id === "journal") return <JournalSection semesterId={semesterId} />;
  if (id === "what-drives-your-grades") return <DriversSection semesterId={semesterId} />;
  if (id === "where-points-leak") return <LeaksSection semesterId={semesterId} />;
  if (id === "what-to-do-next") return <NextSection semesterId={semesterId} />;
  if (id === "gradebook-audit") return <AuditSection semesterId={semesterId} />;
  if (id === "how-you-got-here") return <HowYouGotHere semesterId={semesterId} />;
  if (id === "personal-records") return <RecordsSection semesterId={semesterId} />;
  return undefined;
}
