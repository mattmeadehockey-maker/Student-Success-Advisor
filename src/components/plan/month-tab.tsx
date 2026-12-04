import { Flame } from "lucide-react";
import Link from "next/link";
import { CourseDot } from "@/components/course-chip";
import { getTimelineView } from "@/lib/data/timeline";
import { addDays, formatDay, startOfWeek } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { EmptyBox } from "./empty-box";
import { LoadLabel } from "./load-label";

const WEEKS = 4;

/** This month: the next four weeks, each with its load and exams, so busy weeks are easy to spot. */
export async function MonthTab() {
  const timeline = await getTimelineView();
  if (!timeline) return null;
  const first = startOfWeek(timeline.today);
  const weeks = Array.from({ length: WEEKS }, (_, i) => addDays(first, i * 7));

  return (
    <div className="space-y-6">
      <section aria-labelledby="month-strip-title" className="space-y-2">
        <h3 id="month-strip-title" className="text-sm font-bold">
          The next {WEEKS} weeks
        </h3>
        <ol className="grid gap-2 md:grid-cols-4">
          {weeks.map((monday) => {
            const sunday = addDays(monday, 6);
            const load = timeline.weeks[monday];
            const exams = timeline.items.filter((i) => i.isExam && i.ymd >= monday && i.ymd <= sunday);
            return (
              <li
                key={monday}
                className={cn(
                  "flex flex-col gap-1.5 rounded-md border p-3 text-sm",
                  load?.heavy && "border-amber-500/50 bg-amber-500/[0.07]",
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
                  {load?.heavy && <Flame className="size-3.5 text-amber-600" aria-hidden />}
                  <LoadLabel load={load} />
                </div>
                {exams.length > 0 ? (
                  <ul className="space-y-0.5 text-xs">
                    {exams.map((e) => (
                      <li key={e.id} className="flex items-center gap-1.5">
                        <CourseDot color={e.course.color} />
                        <Link href={`/courses/${e.course.id}`} className="truncate hover:underline">
                          {e.title}
                        </Link>
                        <span className="shrink-0 text-muted-foreground">{formatDay(e.ymd, { weekday: "short" })}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted-foreground">No exams</p>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      <EmptyBox id="exam-prep" title="Exam prep start dates">
        When to start preparing for each exam will appear here.
      </EmptyBox>
      <EmptyBox id="recommendations" title="Recommendations">
        Personal recommendations for this month will appear here.
      </EmptyBox>
    </div>
  );
}
