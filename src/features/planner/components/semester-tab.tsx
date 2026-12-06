import { GpaPath } from "@/features/planner/components/gpa-path";
import { getStatisticsContext } from "@/shared/data/statistics";
import { getPlanView } from "@/features/planner/data/plan";
import { ClassTargets } from "./class-targets";
import { RecommendationList } from "./recommendation-card";
import { Scorecard } from "./scorecard";

/** This semester: where to push, protect and accept, the habit to change, and the path to a GPA goal. */
export async function SemesterTab() {
  const [plan, ctx] = await Promise.all([getPlanView(), getStatisticsContext(undefined)]);
  const top = Math.max(...ctx.scaleRows.map((r) => r.points), 0) || 4;

  return (
    <div className="space-y-6">
      <ClassTargets targets={plan.plan.classTargets} />

      <section id="recommendations" aria-labelledby="recommendations-title" className="scroll-mt-16 space-y-2">
        <h3 id="recommendations-title" className="text-sm font-bold">
          Recommendations for the semester
        </h3>
        <RecommendationList
          cards={plan.plan.semester}
          marks={plan.marks}
          courses={plan.courses}
          today={plan.today}
          empty="Nothing to recommend for the semester yet. It needs a few graded items and a letter target."
        />
      </section>

      <section id="gpa-goal" aria-labelledby="gpa-goal-title" className="scroll-mt-16 rounded-md border bg-card p-4">
        <h3 id="gpa-goal-title" className="text-sm font-bold">
          Path to your GPA goal
        </h3>
        <p className="mb-3 text-xs text-muted-foreground">
          The term GPA you would need to reach a target cumulative GPA.
        </p>
        <div className="text-sm">
          <GpaPath base={ctx.cumulative} top={top} />
        </div>
      </section>

      {plan.scorecard && <Scorecard data={plan.scorecard} />}
    </div>
  );
}
