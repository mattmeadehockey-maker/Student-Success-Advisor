import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/shared/app-shell/page-header";
import { AuditSection } from "@/features/data/components/audit-section";
import { ExamsVsHomeworkSection, ExamWarningSection } from "@/features/insights/components/exam-boxes";
import { HabitsSection } from "@/features/insights/components/habits-section";
import { HeadlineSkeleton, OverviewExtras } from "@/features/home/components/headline-section";
import { HowYouGotHere } from "@/features/insights/components/how-you-got-here";
import { LeaksSection } from "@/features/insights/components/leaks-section";
import { NextSection } from "@/features/planner/components/next-section";
import { StatsHeader } from "@/features/insights/components/stats-header";
import { StatsTabBar } from "@/features/insights/components/stats-tab-bar";
import { StatsTabs } from "@/features/insights/components/stats-tabs";
import { BoxGrid, TabPanel } from "@/features/insights/components/tab-panel";
import { tabFromParam } from "@/features/insights/components/tabs";
import {
  AcrossSemestersNote,
  CareerErrors,
  CareerStanding,
  CareerSummary,
  CareerTargets,
  CareerTrends,
} from "@/features/insights/components/career-section";
import { ALL_SEMESTERS } from "@/shared/stats/scope";
import { getSemesterChoice, statsScopeId } from "@/shared/semester/server";

export const metadata: Metadata = { title: "Statistics" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function StatisticsPage({ searchParams }: PageProps<"/insights/statistics">) {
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
  // The shared choice: the address, else the remembered one. "All semesters" replaces the semester for every section;
  // the tab bar still counts the picked semester's flags.
  const choice = await getSemesterChoice(sp);
  const picked = choice.semesterId;
  const semesterId = statsScopeId(choice);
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
        <BoxGrid twoColumns>
          <HowYouGotHere semesterId={semesterId} />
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
        <>
          <p className="mb-4 text-sm text-muted-foreground">
            Your headlines (Win, Heads up, Do this, What&apos;s working) and course standing are on{" "}
            <Link href="/" className="font-medium text-foreground underline underline-offset-4">
              Home
            </Link>
            .
          </p>
          <Suspense fallback={<HeadlineSkeleton boxes={2} />}>
            <OverviewExtras semesterId={semesterId} />
          </Suspense>
        </>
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
