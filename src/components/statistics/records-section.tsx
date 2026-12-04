import { getStatisticsContext } from "@/lib/data/statistics";
import { formatDay } from "@/lib/dates";
import { STRONG_SCORE_PERCENT } from "@/lib/stats/constants";
import { personalRecords } from "@/lib/stats/records";
import { CourseLink, Figure, pct } from "./driver-parts";
import { StatBox } from "./stat-box";

const day = (ymd: string) => formatDay(ymd, { month: "short", day: "numeric" });

/** Section 8: best score, longest strong streak and most improved course, in one small row. */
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
              : `Needs 2 scores of ${STRONG_SCORE_PERCENT}% or better in a row.`}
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
                : "A course needs 6 scores to compare its halves."}
            </p>
          )}
        </div>
      </div>
    </StatBox>
  );
}
