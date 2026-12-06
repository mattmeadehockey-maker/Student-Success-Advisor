import { getStatisticsContext } from "@/shared/data/statistics";
import { crunchPenalty, journalInsights, spillover } from "@/features/insights/lib/drivers";
import { submissionTiming } from "@/features/insights/lib/canvas-data";
import { scoresByWeekday } from "@/features/insights/lib/weekday";
import { TimingBox, WeekdayBox } from "./canvas-boxes";
import { CourseLink, Figure, GapBar, pct, signed } from "./driver-parts";
import { StatBox } from "@/shared/components/stat-box";
import {
  BUSY_WEEK_EXAMS,
  BUSY_WEEK_HOURS,
  CONFIDENCE_THRESHOLDS,
  DRIVER_MIN_GROUP,
  JOURNAL_WINDOW_DAYS,
} from "@/shared/config";

const NOT_ENOUGH = "Not enough scores on both sides to compare yet.";

/** The habits and circumstances that move your scores, most actionable first. */
export async function DriversSection({ semesterId }: { semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  const scored = { timeZone: ctx.timeZone, semesterStart: ctx.semesterStart };

  const timing = submissionTiming(ctx.courses, scored);
  const weekday = scoresByWeekday(ctx.courses, scored);
  const crunch = crunchPenalty(ctx.courses, ctx.examDates, scored);
  const spill = spillover(ctx.courses, scored);
  const journal = journalInsights(ctx.courses, ctx.journal, scored);

  return (
    <>
      <WeekdayBox weekday={weekday} />
      <TimingBox timing={timing} />

      <StatBox
        id="busy-weeks"
        title="Busy weeks vs light weeks"
        subtitle="Work due in busy weeks vs light weeks"
        sampleSize={crunch.sample}
        emptyMessage={crunch.busyWeeks === 0 ? "No busy weeks yet" : "Not enough scores to compare"}
        emptyHint={`This needs at least ${DRIVER_MIN_GROUP} graded scores due in busy weeks and ${DRIVER_MIN_GROUP} in light weeks, as the Planner's Month tab marks them.`}
        takeaway={crunch.takeaway ?? undefined}
        link={{ href: "/planner/month", label: "See your busy weeks in the Planner" }}
      >
        {crunch.busy && crunch.light ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Figure label="Busy weeks" value={pct(crunch.busy.avg)} note={`${crunch.busy.n} scores`} />
              <Figure label="Light weeks" value={pct(crunch.light.avg)} note={`${crunch.light.n} scores`} />
            </div>
            <p className="text-xs text-muted-foreground">
              A busy week is one the Planner marks: {BUSY_WEEK_HOURS} or more hours of work, or {BUSY_WEEK_EXAMS} or
              more exams. {crunch.busyWeeks} of this semester&apos;s weeks {crunch.busyWeeks === 1 ? "is" : "are"} busy.
            </p>
          </div>
        ) : (
          <p className="text-muted-foreground">
            {crunch.busyWeeks === 0 ? "No week is marked busy yet, so there is nothing to compare." : NOT_ENOUGH}
          </p>
        )}
      </StatBox>

      <StatBox
        id="class-spillover"
        title="How one course affects another"
        subtitle="One course's busy weeks against another course's scores"
        sampleSize={spill.sample}
        emptyMessage="No course-to-course pattern yet"
        emptyHint={`Two courses need at least ${DRIVER_MIN_GROUP} graded scores in the other's busy weeks and ${DRIVER_MIN_GROUP} in its other weeks.`}
        takeaway={spill.takeaway ?? undefined}
        link={{ href: "/planner/month", label: "See your weeks in the Planner" }}
      >
        <ul className="space-y-3">
          {spill.pairs.map((p) => (
            <li key={`${p.from.courseId}-${p.to.courseId}`} className="space-y-1">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <CourseLink {...p.from} /> <span className="text-muted-foreground">busy →</span>{" "}
                <CourseLink {...p.to} /> <span className="text-muted-foreground">scores</span>
              </p>
              <p className="tabular-nums">
                {pct(p.loaded.avg)} <span className="text-muted-foreground">({p.loaded.n}) in busy weeks vs</span>{" "}
                {pct(p.other.avg)} <span className="text-muted-foreground">({p.other.n}) otherwise</span>{" "}
                <span className="font-bold">{signed(p.gap)} pts</span>
              </p>
            </li>
          ))}
          <li className="text-xs text-muted-foreground">
            A course is busy in weeks with an exam, or with more work due than usual for that course.
          </li>
        </ul>
      </StatBox>

      <StatBox
        id="life-events"
        title="How journal entries affect your scores"
        subtitle={`Scores on work due in the ${JOURNAL_WINDOW_DAYS} days after an entry, against your normal in that course`}
        sampleSize={journal.sample}
        emptyMessage="Not enough journal entries yet"
        emptyHint={
          ctx.journal.length === 0
            ? `Add entries with the Journal button in the corner of any page. Tags need graded work due in the ${JOURNAL_WINDOW_DAYS} days after them.`
            : `A tag needs at least ${DRIVER_MIN_GROUP}, and ${CONFIDENCE_THRESHOLDS.low} in all, graded scores due in the ${JOURNAL_WINDOW_DAYS} days after its entries.`
        }
        takeaway={journal.takeaway ?? undefined}
      >
        <ul className="divide-y">
          {journal.tags.map((t) => (
            <li key={t.tag} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="font-bold">{t.tag}</p>
                <p className="text-xs text-muted-foreground">
                  {t.entries} {t.entries === 1 ? "entry" : "entries"}, {t.scores} graded scores after
                </p>
              </div>
              <GapBar
                value={t.delta}
                max={Math.max(10, ...journal.tags.map((x) => Math.abs(x.delta)))}
                label={`Work after ${t.tag} entries scores ${signed(t.delta)} points against your normal`}
              />
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">A pattern, not proof of cause.</p>
      </StatBox>
    </>
  );
}
