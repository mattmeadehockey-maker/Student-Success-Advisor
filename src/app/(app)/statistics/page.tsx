import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { AuditSection } from "@/components/statistics/audit-section";
import { ExamsVsHomeworkSection, ExamWarningSection } from "@/components/statistics/exam-boxes";
import { HabitsSection } from "@/components/statistics/habits-section";
import { HeadlineSection, HeadlineSkeleton } from "@/components/statistics/headline-section";
import { HowYouGotHere } from "@/components/statistics/how-you-got-here";
import { LeaksSection } from "@/components/statistics/leaks-section";
import { NextSection } from "@/components/statistics/next-section";
import { RecordsSection } from "@/components/statistics/records-section";
import { StandingSection } from "@/components/statistics/standing-section";
import { StatsHeader } from "@/components/statistics/stats-header";
import { StatsTabBar } from "@/components/statistics/stats-tab-bar";
import { StatsTabs } from "@/components/statistics/stats-tabs";
import { BoxGrid, TabPanel } from "@/components/statistics/tab-panel";
import { tabFromParam } from "@/components/statistics/tabs";
import { VsClassSection } from "@/components/statistics/vs-class-section";
import {
  AcrossSemestersNote,
  CareerErrors,
  CareerStanding,
  CareerSummary,
  CareerTargets,
  CareerTrends,
} from "@/components/statistics/career-section";
import { ALL_SEMESTERS } from "@/lib/stats/scope";

export const metadata: Metadata = { title: "Statistics" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function StatisticsPage({ searchParams }: PageProps<"/statistics">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Statistics" />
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
  const picked = typeof sp.semester === "string" ? sp.semester : undefined;
  // "All semesters" replaces the semester for every section; the tab bar still counts the picked semester's flags.
  const semesterId = sp.scope === "all" ? ALL_SEMESTERS : picked;
  const tab = tabFromParam(sp.tab);
  return (
    <>
      <Suspense fallback={<PageHeader title="Statistics" />}>
        <StatsHeader semesterId={semesterId} />
      </Suspense>
      <Suspense fallback={<StatsTabs active={tab.id} />}>
        <StatsTabBar active={tab.id} semesterId={picked} />
      </Suspense>
      <TabPanel tab={tab}>{bodyFor(tab.id, semesterId)}</TabPanel>
    </>
  );
}

/** Only the open tab's content is rendered, so only its data loads. */
function bodyFor(tab: string, semesterId: string | undefined): React.ReactNode {
  if (semesterId === ALL_SEMESTERS) return allSemestersBody(tab);
  switch (tab) {
    case "trends":
      return (
        <BoxGrid>
          <HowYouGotHere semesterId={semesterId} />
          <VsClassSection semesterId={semesterId} />
          <RecordsSection semesterId={semesterId} />
        </BoxGrid>
      );
    case "costs":
      return (
        <BoxGrid>
          <ExamWarningSection semesterId={semesterId} />
          <LeaksSection semesterId={semesterId} />
          <ExamsVsHomeworkSection semesterId={semesterId} />
        </BoxGrid>
      );
    case "habits":
      return (
        <BoxGrid>
          <HabitsSection semesterId={semesterId} />
        </BoxGrid>
      );
    case "targets":
      return (
        <BoxGrid>
          <NextSection semesterId={semesterId} />
        </BoxGrid>
      );
    case "checks":
      return (
        <BoxGrid>
          <AuditSection semesterId={semesterId} />
        </BoxGrid>
      );
    default:
      return (
        <div className="space-y-4">
          <Suspense fallback={<HeadlineSkeleton />}>
            <HeadlineSection semesterId={semesterId} />
          </Suspense>
          <BoxGrid>
            <StandingSection semesterId={semesterId} />
          </BoxGrid>
        </div>
      );
  }
}

/**
 * The same tabs for "All semesters". Boxes that work across semesters use every semester's graded work; the rest
 * say in one line why they are shown for one semester, and the career boxes take their place where they fit.
 */
function allSemestersBody(tab: string): React.ReactNode {
  switch (tab) {
    case "trends":
      return (
        <BoxGrid>
          <CareerTrends semesterId={ALL_SEMESTERS} />
          <VsClassSection semesterId={ALL_SEMESTERS} />
          <RecordsSection semesterId={ALL_SEMESTERS} />
        </BoxGrid>
      );
    case "costs":
      return (
        <BoxGrid>
          <AcrossSemestersNote what="Uses every semester in the app. Transcript-only semesters have no assignments, so they aren't included." />
          <ExamWarningSection semesterId={ALL_SEMESTERS} />
          <LeaksSection semesterId={ALL_SEMESTERS} />
          <ExamsVsHomeworkSection semesterId={ALL_SEMESTERS} />
        </BoxGrid>
      );
    case "habits":
      return (
        <BoxGrid>
          <AcrossSemestersNote what="Uses every semester in the app. Transcript-only semesters have no assignments, so they aren't included." />
          <HabitsSection semesterId={ALL_SEMESTERS} />
        </BoxGrid>
      );
    case "targets":
      return (
        <BoxGrid>
          <CareerTargets />
        </BoxGrid>
      );
    case "checks":
      return (
        <BoxGrid>
          <CareerErrors />
        </BoxGrid>
      );
    default:
      return (
        <BoxGrid>
          <CareerSummary semesterId={ALL_SEMESTERS} />
          <CareerStanding semesterId={ALL_SEMESTERS} />
        </BoxGrid>
      );
  }
}
