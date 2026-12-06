import { AutoPlan } from "@/features/planner/components/auto-plan";
import { FocusList } from "@/features/planner/components/focus-list";
import { WeekStrip } from "@/features/planner/components/week-strip";
import { calendarLine } from "@/features/planner/lib/calendar-line";
import { getPlanView } from "@/features/planner/data/plan";
import { getTimelineView } from "@/features/planner/data/timeline";
import { getTodayView } from "@/features/planner/data/today";
import { startOfWeek } from "@/shared/lib/dates";
import { CheckIn } from "./check-in";
import { LoadLabel } from "./load-label";
import { RecommendationList } from "./recommendation-card";
import { WeekRecap } from "./week-recap";
import { BUSY_WEEK_EXAMS, BUSY_WEEK_HOURS } from "@/shared/config";

/** This week: the one-line summary, the Monday to Sunday strip with each day's load, and today's tasks. */
export async function WeekTab() {
  const [today, timeline, plan] = await Promise.all([getTodayView(), getTimelineView(), getPlanView()]);
  if (!today || !timeline) return null;

  const line = calendarLine(
    today.entries.filter((e) => !e.done).map((e) => e.title),
    today.week
      .filter((d) => d.ymd >= timeline.today)
      .flatMap((d) =>
        d.items
          .filter((i) => i.kind === "due" && i.status !== "graded" && i.status !== "submitted")
          .map((i) => ({ title: i.title, dayLabel: d.label })),
      ),
  );
  const load = timeline.weeks[startOfWeek(timeline.today)];

  return (
    <div className="space-y-6">
      <p className="text-sm leading-snug" title={line}>
        <span className="font-medium">{today.todayLabel}.</span> <span className="text-muted-foreground">{line}</span>
      </p>

      <section aria-labelledby="week-strip-title" className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 id="week-strip-title" className="text-sm font-bold">
            This week
          </h3>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            Week load: <LoadLabel load={load} />
            <span>
              · Busy week: {BUSY_WEEK_HOURS}+ hours due or {BUSY_WEEK_EXAMS}+ exams
            </span>
          </p>
        </div>
        <WeekStrip days={today.week} />
      </section>

      <CheckIn today={timeline.today} />

      <section id="recommendations" aria-labelledby="recommendations-title" className="scroll-mt-16 space-y-2">
        <h3 id="recommendations-title" className="text-sm font-bold">
          Recommendations for this week
        </h3>
        <RecommendationList
          cards={plan.plan.week}
          marks={plan.marks}
          courses={plan.courses}
          today={plan.today}
          empty="Nothing to recommend yet. As you add grades, dates and check-ins, suggestions will appear here."
        />
      </section>

      <section aria-labelledby="today-tasks-title" className="space-y-2">
        <h3 id="today-tasks-title" className="text-sm font-bold">
          Today&apos;s tasks
        </h3>
        <FocusList entries={today.entries} />
      </section>

      <WeekRecap recap={plan.recap} />

      <AutoPlan />
    </div>
  );
}
