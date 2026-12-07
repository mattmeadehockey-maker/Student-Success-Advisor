import type { Metadata } from "next";
import { Suspense } from "react";
import { StaleGradesNotice } from "@/features/data/canvas/components/grades-notice";
import {
  AcrossSemestersNote,
  CareerStanding,
  CareerSummary,
  CareerTrends,
} from "@/features/insights/components/career-section";
import { DriversSection } from "@/features/insights/components/drivers-section";
import { ExamsVsHomeworkSection, ExamWarningSection } from "@/features/insights/components/exam-boxes";
import { InsightsTab } from "@/features/insights/components/insights-tab";
import { PointsLostSection } from "@/features/insights/components/points-lost-section";
import { RecordsSection } from "@/features/insights/components/records-section";
import { TrendsSection } from "@/features/insights/components/trends-section";
import { ALL_SEMESTERS, isAllSemesters } from "@/shared/stats/scope";

export const metadata: Metadata = { title: "Insights" };

const ACROSS =
  "Uses every semester in the app. Transcript-only semesters have no assignments, so they aren't included.";

/**
 * Planner → Insights: how your grades are moving (trends, and your records) and what drives them (day of the week, how
 * early you submit, busy weeks, one class affecting another, life events, the exam warning, where points were lost).
 * It follows the semester picker, including All semesters.
 */
export default function InsightsPage({ searchParams }: PageProps<"/planner/insights">) {
  return (
    <>
      <Suspense fallback={null}>
        <StaleGradesNotice />
      </Suspense>
      <h2 id="trends" className="mb-2 text-base font-semibold">
        Trends
      </h2>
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
            <>
              <TrendsSection semesterId={semesterId} />
              <RecordsSection semesterId={semesterId} />
            </>
          )
        }
      />
      <h2 id="drivers" className="mt-8 mb-2 text-base font-semibold">
        What drives your grades
      </h2>
      <InsightsTab
        searchParams={searchParams}
        render={(semesterId) => (
          <>
            {isAllSemesters(semesterId) && <AcrossSemestersNote what={ACROSS} />}
            <DriversSection semesterId={semesterId} />
            <ExamWarningSection semesterId={semesterId} />
            <PointsLostSection semesterId={semesterId} />
            <ExamsVsHomeworkSection semesterId={semesterId} />
          </>
        )}
      />
    </>
  );
}
