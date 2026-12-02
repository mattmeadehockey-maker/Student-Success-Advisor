import { Badge } from "@/components/ui/badge";
import type { CourseStanding } from "@/lib/grades";
import { cn } from "@/lib/utils";

const STYLES: Record<CourseStanding, { label: string; className: string }> = {
  "on-track": { label: "On track", className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  watch: { label: "Watch", className: "bg-amber-500/10 text-amber-700 dark:text-amber-400" },
  "at-risk": { label: "At risk", className: "bg-destructive/10 text-destructive" },
  "no-data": { label: "No grades yet", className: "bg-muted text-muted-foreground" },
};

export function StandingBadge({ standing, className }: { standing: CourseStanding; className?: string }) {
  const s = STYLES[standing];
  return <Badge className={cn(s.className, className)}>{s.label}</Badge>;
}
