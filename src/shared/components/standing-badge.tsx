import { Badge } from "@/shared/ui/badge";
import type { CourseStanding } from "@/shared/grades";
import { cn } from "@/shared/lib/utils";

/** Plain-language meaning of each badge, shown on hover. */
export const STANDING_NOTE: Record<CourseStanding, string> = {
  "on-track": "Reaching your target needs no more than your current average.",
  watch: "Reaching your target takes up to 3 points above your current average.",
  "at-risk": "Reaching your target takes more than 3 points above your current average, or isn't possible.",
  "no-data": "Nothing is graded yet, so there's nothing to compare with.",
};

const STYLES: Record<CourseStanding, { label: string; className: string }> = {
  "on-track": { label: "On track", className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  watch: { label: "Watch", className: "bg-amber-500/10 text-amber-700 dark:text-amber-400" },
  "at-risk": { label: "At risk", className: "bg-destructive/10 text-destructive" },
  "no-data": { label: "No grades yet", className: "bg-muted text-muted-foreground" },
};

export function StandingBadge({ standing, className }: { standing: CourseStanding; className?: string }) {
  const s = STYLES[standing];
  return (
    <Badge className={cn(s.className, className)} title={STANDING_NOTE[standing]}>
      {s.label}
    </Badge>
  );
}
