import { getPlanView } from "@/features/planner/data/plan";
import { PlanStatus } from "./plan-status";

export async function PlanStatusBar() {
  const view = await getPlanView();
  return (
    <PlanStatus
      updatedLabel={view.updatedLabel}
      stale={view.stale}
      staleKey={view.staleKey}
      refreshAvailable={view.refreshAvailable}
    />
  );
}
