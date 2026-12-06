import type { Scorecard as ScorecardData } from "@/features/planner/plan-advice/recap";

/** How the student used the plan so far. Only shown once 10 recommendations were followed. */
export function Scorecard({ data }: { data: ScorecardData }) {
  const stats = [
    { label: "Followed", value: String(data.followed) },
    { label: "Became tasks", value: String(data.tasksAdded) },
    { label: "Tasks finished", value: String(data.tasksFinished) },
    { label: "Marked not useful", value: String(data.notUseful) },
  ];
  return (
    <section aria-labelledby="scorecard-title" className="ui-box">
      <h3 id="scorecard-title" className="ui-panel-title">
        Plan scorecard
      </h3>
      <p className="ui-section-description mb-3">
        How you have used the plan so far. It counts what you did, not whether it worked.
      </p>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label}>
            <dt className="label-caps">{s.label}</dt>
            <dd className="text-xl font-bold tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm">
        You followed {Math.round(data.followedShare)}% of the recommendations you answered.
      </p>
    </section>
  );
}
