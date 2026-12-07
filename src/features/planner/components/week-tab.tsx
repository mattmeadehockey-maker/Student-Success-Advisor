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
import { BUSY_WEEK_EXAMS, BUSY_WEEK_HOURS } from "@/shared/config";

/** This week: the Monday to Sunday calendar first, then the top recommendations beside the week's numbers and today's tasks. */
export async function WeekTab() {
  const [today, timeline, plan] = await Promise.all([getTodayView(), getTimelineView(), getPlanView()]);
  if (!today || !timeline) return null;
  const load = timeline.weeks[startOfWeek(timeline.today)];
  const openTasks = today.entries.filter((e) => !e.done).length;
  const doneTasks = today.entries.length - openTasks;

  return (
    <div className="space-y-3">
      <section aria-labelledby="week-strip-title" className="space-y-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 id="week-strip-title" className="text-sm font-bold">
            {today.todayLabel}
          </h3>
          <p
            className="text-xs text-muted-foreground"
            title={`Busy week: ${BUSY_WEEK_HOURS}+ hours due or ${BUSY_WEEK_EXAMS}+ exams`}
          >
            {load?.busy ? "Busy week" : "Not a busy week"}
          </p>
        </div>
        <WeekStrip days={today.week} />
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-4">
          <section aria-labelledby="today-tasks-title" className="space-y-1.5">
            <h3 id="today-tasks-title" className="text-sm font-bold">
              Today&apos;s tasks
              <span className="ml-2 text-xs font-normal text-muted-foreground">
                {openTasks} to do{doneTasks > 0 ? ` · ${doneTasks} done` : ""}
              </span>
            </h3>
            <FocusList entries={today.entries} />
          </section>

          <section id="recommendations" aria-labelledby="recommendations-title" className="scroll-mt-16 space-y-1.5">
            <h3 id="recommendations-title" className="text-sm font-bold">
              Recommended for this week
              <span className="ml-2 text-xs font-normal text-muted-foreground">Do these first</span>
            </h3>
            <RecommendationList
              cards={plan.plan.week}
              marks={plan.marks}
              courses={plan.courses}
              today={plan.today}
              empty="Nothing to recommend yet. As you add grades, dates and check-ins, suggestions will appear here."
            />
          </section>
        </div>

        <div className="space-y-4">
          <section aria-labelledby="glance-title" className="space-y-1.5">
            <h3 id="glance-title" className="text-sm font-bold">
              This week at a glance
            </h3>
            <WeekSummary days={today.week} load={load} todayYmd={timeline.today} />
          </section>
          <WeekRecap recap={plan.recap} />
        </div>
      </div>

      <AutoPlan />
    </div>
  );
}
