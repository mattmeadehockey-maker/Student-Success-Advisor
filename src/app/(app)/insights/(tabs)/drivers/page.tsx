import type { Metadata } from "next";
import { AcrossSemestersNote } from "@/features/insights/components/career-section";
import { ExamWarningSection } from "@/features/insights/components/exam-boxes";
import { DriversSection } from "@/features/insights/components/drivers-section";
import { InsightsTab } from "@/features/insights/components/insights-tab";
import { isAllSemesters } from "@/shared/stats/scope";

export const metadata: Metadata = { title: "Drivers" };

/**
 * Insights → Drivers: the six diagnostic boxes (day of the week, how early you submit, busy weeks, one class
 * affecting another, life events from the journal, and the exam warning).
 */
export default function DriversPage({ searchParams }: PageProps<"/insights/drivers">) {
  return (
    <InsightsTab
      searchParams={searchParams}
      render={(semesterId) => (
        <>
          {isAllSemesters(semesterId) && (
            <AcrossSemestersNote what="Uses every semester in the app. Transcript-only semesters have no assignments, so they aren't included." />
          )}
          <DriversSection semesterId={semesterId} />
          <ExamWarningSection semesterId={semesterId} />
        </>
      )}
    />
  );
}
