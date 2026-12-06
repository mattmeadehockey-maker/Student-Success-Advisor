"use client";

import { CalendarClock } from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { CourseChip } from "@/shared/components/course-chip";
import { Badge } from "@/shared/ui/badge";
import { Checkbox } from "@/shared/ui/checkbox";
import { ScrollArea } from "@/shared/ui/scroll-area";
import { setTaskDone } from "@/features/courses/actions";
import type { TodayEntry } from "@/features/planner/data/today";
import { cn } from "@/shared/lib/utils";
import { formatMinutes } from "@/shared/lib/format";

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
      <p className="border-y border-dashed border-rule-strong p-4 text-sm text-muted-foreground">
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
    <ScrollArea label="Today's tasks" className="border-y border-rule-strong">
      <ol className="divide-y" aria-busy={pending}>
        {optimistic.map((e, i) => {
          const rank = ranks[i];
          return (
            <li key={e.key} className={cn("flex gap-3 px-1 py-1.5", e.done && "bg-muted/40")}>
              <span className="figure w-4 shrink-0 text-right text-[15px] leading-5 text-muted-foreground">
                {e.done ? "" : rank}
              </span>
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
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  <span className={cn("text-sm font-medium", e.done && "text-muted-foreground line-through")}>
                    {e.title}
                  </span>
                  <CourseChip course={e.course} />
                  {e.forAssignment && <span className="text-xs text-muted-foreground">for {e.forAssignment}</span>}
                  {minutes(e.estimatedMinutes) && (
                    <span className="text-xs text-muted-foreground">{minutes(e.estimatedMinutes)}</span>
                  )}
                  {e.kind === "deadline" && (
                    <Badge variant="outline">
                      {e.plannedLabel
                        ? `Planned for ${e.plannedLabel === "Tomorrow" ? "tomorrow" : e.plannedLabel}`
                        : "No task planned"}
                    </Badge>
                  )}
                  {e.carriedOver && !e.done && <Badge variant="secondary">Carried over</Badge>}
                </div>
                {!e.done && <p className="marginalia truncate text-[13px] leading-4">{e.reasons.join(" · ")}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </ScrollArea>
  );
}
