import Link from "next/link";
import { CourseDot } from "@/shared/components/course-chip";
import type { TimelineView } from "@/features/planner/data/timeline";
import { addDays, formatDay, startOfWeek } from "@/shared/lib/dates";
import { cn } from "@/shared/lib/utils";
import { courseHref } from "@/features/planner/data/personal";
import { LoadLabel } from "./load-label";

/** The next four weeks side by side: each week's load, with busy weeks tinted and its exams listed. */
export function WeeksRow({ timeline, weeks = 4 }: { timeline: TimelineView; weeks?: number }) {
  const first = startOfWeek(timeline.today);
  const mondays = Array.from({ length: weeks }, (_, i) => addDays(first, i * 7));
  return (
    <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" aria-label={`The next ${weeks} weeks`}>
      {mondays.map((monday) => {
        const sunday = addDays(monday, 6);
        const load = timeline.weeks[monday];
        const exams = timeline.items.filter((i) => i.isExam && i.ymd >= monday && i.ymd <= sunday);
        return (
          <li
            key={monday}
            className={cn(
              "flex min-h-24 flex-col gap-1 rounded-md border p-2 text-sm",
              load?.busy && "border-amber-500/50 bg-amber-500/[0.07]",
            )}
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-bold">
                {formatDay(monday, { month: "short", day: "numeric" })} to{" "}
                {formatDay(sunday, { month: "short", day: "numeric" })}
              </span>
              {monday === first && <span className="label-caps">Now</span>}
            </div>
            <div className="flex items-center gap-1">
              <LoadLabel load={load} />
            </div>
            {exams.length > 0 ? (
              <ul className="space-y-0.5 text-xs">
                {exams.slice(0, 2).map((e) => (
                  <li key={e.id} className="flex items-center gap-1.5">
                    <CourseDot color={e.course.color} />
                    <Link href={courseHref(e.course) ?? "/planner/calendar"} className="truncate hover:underline">
                      {e.title}
                    </Link>
                    <span className="shrink-0 text-muted-foreground">{formatDay(e.ymd, { weekday: "short" })}</span>
                  </li>
                ))}
                {exams.length > 2 && <li className="text-muted-foreground">+{exams.length - 2} more</li>}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">No exams</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
