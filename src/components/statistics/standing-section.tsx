import { getStatisticsContext } from "@/lib/data/statistics";
import { computeStanding } from "@/lib/stats/standing";
import { StandingTable } from "./standing-table";
import { StatBox } from "./stat-box";

/** Section 1: one table, one row per course, showing how much of each grade is real. */
export async function StandingSection({ semesterId }: { semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  const standing = computeStanding(ctx.courses, { timeZone: ctx.timeZone, semesterStart: ctx.semesterStart });

  if (standing.rows.length === 0) {
    return (
      <StatBox
        wide
        id="grade-status"
        title="Grade status by class"
        subtitle="Grade, how much of it is in, and how close the next letter is"
        sampleSize={0}
        emptyMessage="No courses in this semester yet"
        link={{ href: "/courses", label: "Add a course" }}
      />
    );
  }

  return (
    <StatBox
      wide
      id="grade-status"
      title="Grade status by class"
      subtitle="Grade, how much of it is in, and how close the next letter is. Open a row for what is not posted or waiting, the cushion before a drop, and consistency."
      sampleSize={ctx.scoredCount}
      takeaway={standing.takeaway ?? undefined}
      link={{ href: "/courses", label: "Open your courses" }}
    >
      <StandingTable rows={standing.rows} total={standing.total} />
    </StatBox>
  );
}
