import { getPlanView } from "@/features/planner/data/plan";
import { getTimelineView } from "@/features/planner/data/timeline";
import { CourseTargets } from "./course-targets";
import { MonthTab } from "./month-tab";
import { RecommendationList } from "./recommendation-card";
import { Scorecard } from "./scorecard";
import { SemesterHours } from "./week-hours";

const panel = "rounded-[var(--radius-panel)] border bg-card p-6 shadow-[var(--shadow-box)]";

/** Semester: hours due each week with the busy ones marked, what to do first, and the detail one click away. */
export async function SemesterTab() {
  const [plan, timeline] = await Promise.all([getPlanView(), getTimelineView()]);

  return (
    <div className="space-y-4">
      {timeline && <SemesterHours timeline={timeline} />}

      <section id="recommendations" aria-labelledby="recommendations-title" className={`${panel} scroll-mt-16`}>
        <h2 id="recommendations-title" className="label-caps mb-3">
          Do these first
        </h2>
        <RecommendationList
          cards={plan.plan.semester.slice(0, 3)}
          marks={plan.marks}
          courses={plan.courses}
          today={plan.today}
          empty="Nothing to recommend for the semester yet. It needs a few graded items and a letter target."
        />
      </section>

      <details className="rounded-[var(--radius-panel)] border bg-card px-6 py-4 shadow-[var(--shadow-box)]">
        <summary className="cursor-pointer text-sm font-medium">
          More detail
          <span className="ml-2 text-xs font-normal text-muted-foreground">
            Targets, the next four weeks, exam prep dates
          </span>
        </summary>
        <div className="mt-4 space-y-4">
          <div className="grid gap-3 lg:grid-cols-2">
            <CourseTargets targets={plan.plan.classTargets} />
            {plan.scorecard && <Scorecard data={plan.scorecard} />}
          </div>
          <MonthTab />
        </div>
      </details>
    </div>
  );
}
