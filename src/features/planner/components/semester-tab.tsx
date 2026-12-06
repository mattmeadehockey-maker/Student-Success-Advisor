import { getPlanView } from "@/features/planner/data/plan";
import { CourseTargets } from "./course-targets";
import { RecommendationList } from "./recommendation-card";
import { Scorecard } from "./scorecard";

/** This semester: where to push, protect and accept, and the habit to change. The GPA goal path is on Focus. */
export async function SemesterTab() {
  const plan = await getPlanView();

  return (
    <div className="space-y-6">
      <CourseTargets targets={plan.plan.classTargets} />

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

      {plan.scorecard && <Scorecard data={plan.scorecard} />}
    </div>
  );
}
