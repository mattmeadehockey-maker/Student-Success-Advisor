import type { Metadata } from "next";
import { AcrossSemestersNote } from "@/features/insights/components/career-section";
import { ExamsVsHomeworkSection } from "@/features/insights/components/exam-boxes";
import { InsightsTab } from "@/features/insights/components/insights-tab";
import { PointsLostSection } from "@/features/insights/components/points-lost-section";
import { isAllSemesters } from "@/shared/stats/scope";

export const metadata: Metadata = { title: "Lost points" };

/**
 * Insights → Lost points: the GPA waterfall (GPA lost by class), the points-lost leaderboard (assignments that cost
 * you the most) and performance by kind of work (scores by assignment type, exams vs homework).
 */
export default function LostPointsPage({ searchParams }: PageProps<"/insights/lost-points">) {
  return (
    <InsightsTab
      searchParams={searchParams}
      render={(semesterId) => (
        <>
          {isAllSemesters(semesterId) && (
            <AcrossSemestersNote what="Uses every semester in the app. Transcript-only semesters have no assignments, so they aren't included." />
          )}
          <PointsLostSection semesterId={semesterId} />
          <ExamsVsHomeworkSection semesterId={semesterId} />
        </>
      )}
    />
  );
}
