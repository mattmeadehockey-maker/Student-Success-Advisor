import { getStatisticsContext } from "@/shared/data/statistics";
import { formatDay } from "@/shared/lib/dates";
import { RECORDS_MIN_PER_HALF, STREAK_MIN, STRONG_SCORE_PERCENT } from "@/shared/config";
import { personalRecords } from "@/features/insights/lib/records";
import { StatBox } from "@/shared/components/stat-box";
import { CourseLink, Figure, pct } from "./driver-parts";

const day = (ymd: string) => formatDay(ymd, { month: "short", day: "numeric" });

/**
 * Insights → Records: best score, longest streak of strong scores and most improved course, from personalRecords
 * (the same records the Win card reads).
 */
export async function RecordsSection({ semesterId }: { semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  const records = personalRecords(ctx.courses, { timeZone: ctx.timeZone, semesterStart: ctx.semesterStart });
  const { best, streak, mostImproved } = records;

  return (
    <StatBox
      wide
      id="personal-bests"
      title="Personal bests"
      subtitle="Extra credit and undated work are left out."
      sampleSize={records.sample}
      emptyMessage="No records yet"
      takeaway={records.takeaway ?? undefined}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1">
          <Figure
            label="Best score"
            value={best ? pct(best.percent) : "—"}
            note={best ? `${best.earned} of ${best.possible} points` : undefined}
          />
          {best ? (
            <p>
              <span className="font-bold">{best.title}</span>
              {best.day && <span className="text-muted-foreground"> · {day(best.day)}</span>}
              <br />
              <CourseLink courseId={best.courseId} code={best.code} color={best.color} />
            </p>
          ) : (
            <p className="text-muted-foreground">Nothing graded yet.</p>
          )}
        </div>

        <div className="space-y-1">
          <Figure
            label={`Longest streak at ${STRONG_SCORE_PERCENT}%+`}
            value={streak ? `${streak.length} in a row` : "—"}
            note={streak?.ongoing ? "Still going" : undefined}
          />
          <p className="text-muted-foreground">
            {streak
              ? `${day(streak.from)} to ${day(streak.to)}${streak.codes.length > 1 ? `, across ${streak.codes.join(", ")}` : ` in ${streak.codes[0]}`}`
              : `Needs ${STREAK_MIN} scores of ${STRONG_SCORE_PERCENT}% or better in a row.`}
          </p>
        </div>

        <div className="space-y-1">
          <Figure
            label="Most improved course"
            value={mostImproved ? `+${Math.round(mostImproved.change * 10) / 10} pts` : "—"}
            note={mostImproved ? "Second half vs first half" : undefined}
          />
          {mostImproved ? (
            <p>
              <CourseLink courseId={mostImproved.courseId} code={mostImproved.code} color={mostImproved.color} />
              <span className="text-muted-foreground">
                {" "}
                {pct(mostImproved.first)} → {pct(mostImproved.second)}
              </span>
            </p>
          ) : (
            <p className="text-muted-foreground">
              {records.courseComparisons > 0
                ? "No course is ahead of its first half."
                : `A course needs ${RECORDS_MIN_PER_HALF * 2} scores to compare its halves.`}
            </p>
          )}
        </div>
      </div>
    </StatBox>
  );
}
