import Link from "next/link";
import { getStatisticsContext } from "@/shared/data/statistics";
import { standingFor } from "@/shared/data/cached-stats";
import { InfoTitle } from "@/shared/components/info-button";
import { Ring } from "@/shared/components/ring";
import { startOfWeek } from "@/shared/lib/dates";
import { getTimelineView } from "@/features/planner/data/timeline";
import { hoursRing } from "@/features/home/lib/rings";
import { semesterBar } from "@/features/home/lib/semester-bar";
import { goalsFor, onTimeFor } from "@/features/home/data/rings";
import { MetricFigures } from "./metric-figures";

/** Today: how much of the semester is earned, as one ring, the courses behind it, and three plain figures. */
export async function TodayOverview({ semesterId }: { semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  const standing = standingFor(ctx);
  const timeline = await getTimelineView();

  const today = timeline?.today;
  const load = timeline && today ? timeline.weeks[startOfWeek(today)] : undefined;
  const goals = goalsFor(ctx.courses);
  const hours = hoursRing(load?.hours ?? 0);
  const onTime = onTimeFor(ctx.courses, new Date());
  const bar = semesterBar(standing.rows);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-10 py-6 md:py-10">
      <section aria-label="Semester progress" className="flex flex-col items-center">
        <Ring fraction={bar.percent / 100} size={240} stroke={12}>
          <span className="figure text-6xl tabular-nums">{Math.round(bar.percent)}%</span>
        </Ring>
        <InfoTitle
          as="p"
          label="About the semester ring"
          className="mt-4 justify-center text-sm text-muted-foreground"
          wrapperClassName="mt-1 flex w-full flex-col items-center"
          note={<>How much of each course&apos;s final grade already has a score, averaged across your courses.</>}
        >
          of semester earned
        </InfoTitle>

        <ul className="mt-6 grid w-full grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4" aria-label="Earned by course">
          {bar.segments.map((s) => (
            <li key={s.courseId}>
              <Link
                href={`/courses/${s.courseId}`}
                className="flex flex-col items-center gap-0.5 rounded-md py-1 text-center hover:bg-muted/50"
              >
                <span className="figure text-xl tabular-nums">{Math.round(s.fill)}%</span>
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="size-2 rounded-full" style={{ backgroundColor: s.color }} aria-hidden />
                  {s.code}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="This week" className="border-t pt-8">
        <MetricFigures
          metrics={[
            { label: goals.label, display: goals.display, definition: goals.definition },
            { label: hours.label, display: hours.display, definition: hours.definition, warn: hours.over },
            { label: onTime.label, display: onTime.display, definition: onTime.definition },
          ]}
        />
      </section>
    </div>
  );
}

export function TodayOverviewSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-10 py-6 md:py-10">
      <div className="size-60 animate-pulse rounded-full border-[12px] border-muted/60" />
      <div className="grid w-full grid-cols-3 gap-4 border-t pt-8">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="mx-auto h-14 w-20 animate-pulse rounded-md bg-muted/40" />
        ))}
      </div>
    </div>
  );
}
