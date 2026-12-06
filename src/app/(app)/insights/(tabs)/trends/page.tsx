import type { Metadata } from "next";
import { CareerStanding, CareerSummary, CareerTrends } from "@/features/insights/components/career-section";
import { HowYouGotHere } from "@/features/insights/components/how-you-got-here";
import { InsightsTab } from "@/features/insights/components/insights-tab";
import { ALL_SEMESTERS, isAllSemesters } from "@/shared/stats/scope";

export const metadata: Metadata = { title: "Trends" };

/** Insights → Trends. For All semesters: the career summary, term by term and GPA by term. */
export default function TrendsPage({ searchParams }: PageProps<"/insights/trends">) {
  return (
    <InsightsTab
      searchParams={searchParams}
      twoColumns
      render={(semesterId) =>
        isAllSemesters(semesterId) ? (
          <>
            <CareerSummary semesterId={ALL_SEMESTERS} />
            <CareerStanding semesterId={ALL_SEMESTERS} />
            <CareerTrends semesterId={ALL_SEMESTERS} />
          </>
        ) : (
          <HowYouGotHere semesterId={semesterId} />
        )
      }
    />
  );
}
