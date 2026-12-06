import { ChevronRight } from "lucide-react";
import type { PlanView } from "@/features/planner/data/plan";

/** Last week in a few sentences, closed until the student opens it. */
export function WeekRecap({ recap }: { recap: PlanView["recap"] }) {
  return (
    <details className="group rounded-md border bg-card">
      <summary className="flex cursor-pointer list-none items-center gap-2 p-3 text-sm font-bold [&::-webkit-details-marker]:hidden">
        <ChevronRight
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
          aria-hidden
        />
        Last week&apos;s recap
        <span className="text-xs font-normal text-muted-foreground">{recap.summary.label}</span>
      </summary>
      <ul className="space-y-1 border-t px-4 py-3 text-sm">
        {recap.lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </details>
  );
}
