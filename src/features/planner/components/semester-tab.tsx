import { getPlanView } from "@/features/planner/data/plan";
import { getTimelineView } from "@/features/planner/data/timeline";
import { CourseTargets } from "./course-targets";
import { RecommendationList } from "./recommendation-card";
import { Scorecard } from "./scorecard";
import { WeeksRow } from "./weeks-row";

/** This semester: the next weeks first, then the top recommendations beside the target for each course. */
export async function SemesterTab() {
  const [plan, timeline] = await Promise.all([getPlanView(), getTimelineView()]);

  return (
    <div className="space-y-3">
      {timeline && (
        <section aria-labelledby="semester-strip-title" className="space-y-1.5">
          <h3 id="semester-strip-title" className="text-sm font-bold">
            The next 4 weeks
          </h3>
          <WeeksRow timeline={timeline} />
        </section>
      )}

      <div className="grid gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section id="recommendations" aria-labelledby="recommendations-title" className="scroll-mt-16 space-y-1.5">
          <h3 id="recommendations-title" className="text-sm font-bold">
            Do these first
          </h3>
          <RecommendationList
            cards={plan.plan.semester}
            marks={plan.marks}
            courses={plan.courses}
            today={plan.today}
            empty="Nothing to recommend for the semester yet. It needs a few graded items and a letter target."
          />
        </section>
        <div className="space-y-3">
          <CourseTargets targets={plan.plan.classTargets} />
          {plan.scorecard && <Scorecard data={plan.scorecard} />}
        </div>
      </div>
    </div>
  );
}
