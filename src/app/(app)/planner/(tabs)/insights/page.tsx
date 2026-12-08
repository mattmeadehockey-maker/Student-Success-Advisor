import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/shared/app-shell/page-header";
import { StaleGradesNotice } from "@/features/data/canvas/components/grades-notice";
import { InsightsTab } from "@/features/insights/components/insights-tab";
import { InsightsList } from "@/features/insights/components/insights-list";

export const metadata: Metadata = { title: "Insights" };

/**
 * Progress → All findings: one list of what the data says about your grades, strongest finding first. Each row is a short
 * finding with the chart behind "Show detail". The order is worked out per student (see lib/rank.ts) and follows the
 * semester picker, including All semesters.
 */
export default function InsightsPage({ searchParams }: PageProps<"/planner/insights">) {
  return (
    <>
      <PageHeader
        title="All findings"
        actions={
          <Link href="/progress" className="text-sm font-medium text-primary hover:underline">
            ← Back to Progress
          </Link>
        }
      />
      <Suspense fallback={null}>
        <StaleGradesNotice />
      </Suspense>
      <p
        className="mx-auto mb-3 max-w-3xl text-sm text-muted-foreground"
        title="Each finding is scored by how much data is behind it, whether you can act on it, and how big it is. Findings without enough data wait at the bottom."
      >
        Ranked for you: the findings that matter most come first.
      </p>
      <InsightsTab
        plain
        searchParams={searchParams}
        render={(semesterId) => <InsightsList semesterId={semesterId} />}
      />
    </>
  );
}
