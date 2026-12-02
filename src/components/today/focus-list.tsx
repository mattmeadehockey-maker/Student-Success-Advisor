"use client";

import { CalendarClock } from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { CourseChip } from "@/components/course-chip";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { setTaskDone } from "@/lib/actions";
import type { TodayEntry } from "@/lib/data/today";
import { cn } from "@/lib/utils";
import { formatMinutes } from "@/lib/format";

function minutes(m: number | null) {
  return m ? formatMinutes(m) : null;
}

export function FocusList({ entries }: { entries: TodayEntry[] }) {
  const [pending, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(entries, (state, update: { key: string; done: boolean }) =>
    state.map((e) => (e.key === update.key ? { ...e, done: update.done } : e)),
  );

  if (entries.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
        Nothing planned and nothing due in the next 48 hours.
      </p>
    );
  }

  const toggle = (entry: TodayEntry, done: boolean) => {
    if (!entry.taskId) return;
    startTransition(async () => {
      setOptimistic({ key: entry.key, done });
      await setTaskDone(entry.taskId!, done);
    });
  };

  // Rank counts only open items, so a checked-off item doesn't shift the numbers above it.
  const ranks = optimistic.reduce<number[]>((acc, e) => [...acc, (acc.at(-1) ?? 0) + (e.done ? 0 : 1)], []);
  return (
    <ol className="divide-y rounded-lg border" aria-busy={pending}>
      {optimistic.map((e, i) => {
        const rank = ranks[i];
        return (
          <li key={e.key} className={cn("flex gap-3 p-4", e.done && "bg-muted/30")}>
            <div className="flex w-6 shrink-0 flex-col items-center gap-2 pt-0.5">
              <span className="text-xs font-semibold tabular-nums text-muted-foreground">{e.done ? "" : rank}</span>
            </div>
            <div className="pt-0.5">
              {e.kind === "task" ? (
                <Checkbox
                  checked={e.done}
                  onCheckedChange={(checked) => toggle(e, checked === true)}
                  aria-label={`Mark "${e.title}" ${e.done ? "not done" : "done"}`}
                />
              ) : (
                <CalendarClock className="size-4 text-muted-foreground" aria-label="Deadline" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className={cn("font-medium", e.done && "text-muted-foreground line-through")}>{e.title}</span>
                {e.kind === "deadline" && (
                  <Badge variant="outline">{e.plannedLabel ? `Planned for ${e.plannedLabel === "Tomorrow" ? "tomorrow" : e.plannedLabel}` : "No task planned"}</Badge>
                )}
                {e.carriedOver && !e.done && <Badge variant="secondary">Carried over</Badge>}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                <CourseChip course={e.course} />
                {e.forAssignment && <span className="text-xs text-muted-foreground">for {e.forAssignment}</span>}
                {minutes(e.estimatedMinutes) && (
                  <span className="text-xs text-muted-foreground">{minutes(e.estimatedMinutes)}</span>
                )}
              </div>
              {!e.done && <p className="mt-1.5 text-sm text-muted-foreground">{e.reasons.join(" · ")}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
