import { Flame } from "lucide-react";
import Link from "next/link";
import { CourseDot } from "@/shared/components/course-chip";
import { getPlanView } from "@/features/planner/data/plan";
import { getTimelineView } from "@/features/planner/data/timeline";
import { addDays, formatDay, startOfWeek } from "@/shared/lib/dates";
import { cn } from "@/shared/lib/utils";
import { ExamPrepDates } from "./exam-prep-dates";
import { LoadLabel } from "./load-label";
import { RecommendationList } from "./recommendation-card";

const WEEKS = 4;

/** This month: the next four weeks, each with its load and exams, so busy weeks are easy to spot. */
export async function MonthTab() {
  const [timeline, plan] = await Promise.all([getTimelineView(), getPlanView()]);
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

      <ExamPrepDates dates={plan.plan.examPrep} today={plan.today} />

      <section id="recommendations" aria-labelledby="recommendations-title" className="scroll-mt-16 space-y-2">
        <h3 id="recommendations-title" className="text-sm font-bold">
          Recommendations for this month
        </h3>
        <RecommendationList
          cards={plan.plan.month}
          marks={plan.marks}
          courses={plan.courses}
          today={plan.today}
          empty="Nothing to recommend for the month yet. Exam dates, busy weeks and what you've logged will show up here."
        />
      </section>
    </div>
  );
}
