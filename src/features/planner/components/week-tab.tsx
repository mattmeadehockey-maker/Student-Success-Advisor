import { AutoPlan } from "@/features/planner/components/auto-plan";
import { FocusList } from "@/features/planner/components/focus-list";
import { WeekStrip } from "@/features/planner/components/week-strip";
import { getPlanView } from "@/features/planner/data/plan";
import { getTimelineView } from "@/features/planner/data/timeline";
import { getTodayView } from "@/features/planner/data/today";
import { startOfWeek } from "@/shared/lib/dates";
import { RecommendationList } from "./recommendation-card";
import { WeekRecap } from "./week-recap";
import { WeekSummary } from "./week-summary";
import { HourEstimates, WeekHours } from "./week-hours";

const panel = "rounded-[var(--radius-panel)] border bg-card p-6 shadow-[var(--shadow-box)]";

/** This week: hours due each day against your limit, what to do next, and the detail behind it one click away. */
export async function WeekTab() {
  const [today, timeline, plan] = await Promise.all([getTodayView(), getTimelineView(), getPlanView()]);
  if (!today || !timeline) return null;
  const load = timeline.weeks[startOfWeek(timeline.today)];
  const openTasks = today.entries.filter((e) => !e.done).length;

  return (
    <div className="space-y-4">
      <WeekHours days={today.week} capHours={today.plan.capMinutes / 60} />

      <section id="recommendations" aria-labelledby="recommendations-title" className={`${panel} scroll-mt-16`}>
        <h2 id="recommendations-title" className="label-caps mb-3">
          Do these first
        </h2>
        <RecommendationList
          cards={plan.plan.week.slice(0, 3)}
          marks={plan.marks}
          courses={plan.courses}
          today={plan.today}
          empty="Nothing to recommend yet. As you add grades, dates and check-ins, suggestions will appear here."
        />
      </section>

      <HourEstimates days={today.week} />

      <details className="rounded-[var(--radius-panel)] border bg-card px-6 py-4 shadow-[var(--shadow-box)]">
        <summary className="cursor-pointer text-sm font-medium">
          More detail
          <span className="ml-2 text-xs font-normal text-muted-foreground">
            Day by day, today&apos;s tasks ({openTasks} to do), recap
          </span>
        </summary>
        <div className="mt-4 space-y-4">
          <WeekStrip days={today.week} />
          <div className="grid gap-4 lg:grid-cols-2">
            <section aria-labelledby="today-tasks-title" className="space-y-1.5">
              <h3 id="today-tasks-title" className="text-sm font-bold">
                Today&apos;s tasks
              </h3>
              <FocusList entries={today.entries} />
            </section>
            <div className="space-y-4">
              <WeekSummary days={today.week} load={load} todayYmd={timeline.today} />
              <WeekRecap recap={plan.recap} />
            </div>
          </div>
          <AutoPlan />
        </div>
      </details>
    </div>
  );
}
