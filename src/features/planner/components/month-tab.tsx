import { getPlanView } from "@/features/planner/data/plan";
import { getTimelineView } from "@/features/planner/data/timeline";
import { ExamPrepDates } from "./exam-prep-dates";
import { RecommendationList } from "./recommendation-card";
import { WeeksRow } from "./weeks-row";

/** This month: the next four weeks first, then the top recommendations beside the exam prep dates. */
export async function MonthTab() {
  const [timeline, plan] = await Promise.all([getTimelineView(), getPlanView()]);
  if (!timeline) return null;

  return (
    <div className="space-y-3">
      <section aria-labelledby="month-strip-title" className="space-y-1.5">
        <h3 id="month-strip-title" className="text-sm font-bold">
          The next 4 weeks
        </h3>
        <WeeksRow timeline={timeline} />
      </section>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section id="recommendations" aria-labelledby="recommendations-title" className="scroll-mt-16 space-y-1.5">
          <h3 id="recommendations-title" className="text-sm font-bold">
            Do these first
          </h3>
          <RecommendationList
            cards={plan.plan.month}
            marks={plan.marks}
            courses={plan.courses}
            today={plan.today}
            empty="Nothing to recommend for the month yet. Exam dates, busy weeks and what you've logged will show up here."
          />
        </section>
        <ExamPrepDates dates={plan.plan.examPrep} today={plan.today} />
      </div>
    </div>
  );
}
