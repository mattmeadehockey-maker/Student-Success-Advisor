import Link from "next/link";
import { getPlanView } from "@/features/planner/data/plan";
import { PLAN_VIEWS, type PlanViewId } from "@/features/planner/routes";
import { cn } from "@/shared/lib/utils";
import { PlanStatus } from "./plan-status";

/** The top of the Plan page: the week's focus in one sentence, the view switch and when the plan was last updated. */
export async function PlanHeader({ view }: { view: PlanViewId }) {
  const plan = await getPlanView();
  const { focus } = plan.plan;
  return (
    <header className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-md border bg-card px-3 py-2">
      <div className="min-w-0 flex-1 basis-72">
        <h2 className="label-caps">Focus of the week</h2>
        <p className="text-sm font-bold" title={plan.earlyNote ?? undefined}>
          {focus ?? "Nothing stands out yet. Keep to your normal routine, and check back as grades and dates come in."}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <nav className="inline-flex rounded-lg border p-0.5 text-sm" aria-label="Plan view">
          {PLAN_VIEWS.map((v) => (
            <Link
              key={v.id}
              href={`/planner/plan?view=${v.id}`}
              title={v.blurb}
              aria-current={view === v.id ? "page" : undefined}
              className={cn(
                "rounded-md px-3 py-1 text-muted-foreground hover:text-foreground",
                view === v.id && "bg-muted text-foreground",
              )}
            >
              {v.label}
            </Link>
          ))}
        </nav>
        <PlanStatus
          updatedLabel={plan.updatedLabel}
          stale={plan.stale}
          staleKey={plan.staleKey}
          refreshAvailable={plan.refreshAvailable}
        />
      </div>
    </header>
  );
}
