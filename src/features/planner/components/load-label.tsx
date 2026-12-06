import { Flame } from "lucide-react";
import type { WeekLoad } from "@/features/planner/plan/load";
import { cn } from "@/shared/lib/utils";

/** "14h · 1 exam", with a flame when the week is busy (the study-load rule in src/lib/plan/load.ts). */
export function LoadLabel({ load, compact = false }: { load: WeekLoad | undefined; compact?: boolean }) {
  if (!load) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs tabular-nums",
        load.busy ? "font-medium text-amber-800 dark:text-amber-300" : "text-muted-foreground",
      )}
    >
      {load.busy && <Flame className="size-3.5 text-amber-600" aria-label="Busy week" />}
      {Math.round(load.hours)}h{!compact && load.exams > 0 && ` · ${load.exams} exam${load.exams > 1 ? "s" : ""}`}
    </span>
  );
}
