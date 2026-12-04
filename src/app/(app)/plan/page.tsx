import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/app-shell/no-data";
import { PageHeader } from "@/components/app-shell/page-header";
import { FocusOfWeek } from "@/components/plan/focus-of-week";
import { MonthTab } from "@/components/plan/month-tab";
import { PlanStatusBar } from "@/components/plan/plan-status-bar";
import { PlanTabBar } from "@/components/plan/plan-tab-bar";
import { PLAN_TABS, planTabFromParam } from "@/components/plan/plan-tabs";
import { SemesterTab } from "@/components/plan/semester-tab";
import { WeekTab } from "@/components/plan/week-tab";
import { StatBoxSkeleton } from "@/components/statistics/stat-box";

export const metadata: Metadata = { title: "Plan" };

const DESCRIPTION = "What to do next, based on your own grades, calendar and habits.";

export default function PlanPage({ searchParams }: PageProps<"/plan">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Plan" description={DESCRIPTION} />
          <Loading label="your plan" />
        </>
      }
    >
      <PlanContent searchParams={searchParams} />
    </Suspense>
  );
}

async function PlanContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const tab = planTabFromParam(sp.tab);
  return (
    <>
      <PageHeader title="Plan" description={DESCRIPTION} />
      <Suspense fallback={<div className="mb-3 h-6" />}>
        <PlanStatusBar />
      </Suspense>
      <Suspense
        fallback={<div className="mb-4 h-20 animate-pulse rounded-md bg-muted" role="status" aria-label="Loading" />}
      >
        <FocusOfWeek />
      </Suspense>
      <PlanTabBar active={tab.id} />
      <div
        id="plan-tab-panel"
        role="tabpanel"
        aria-labelledby={`plan-tab-${tab.id}`}
        tabIndex={-1}
        className="outline-none"
      >
        <p className="mb-3 text-sm text-muted-foreground">{PLAN_TABS.find((t) => t.id === tab.id)?.blurb}</p>
        <Suspense fallback={<StatBoxSkeleton wide />}>
          {tab.id === "month" ? <MonthTab /> : tab.id === "semester" ? <SemesterTab /> : <WeekTab />}
        </Suspense>
      </div>
    </>
  );
}
