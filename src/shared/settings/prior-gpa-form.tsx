"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { savePriorGpa } from "@/features/courses/actions";
import { cn } from "@/shared/lib/utils";

/** Cumulative GPA and graded credits from before the courses tracked in the app. Both empty removes them. */
export function PriorGpaForm({ gpa, credits }: { gpa: number | null; credits: number | null }) {
  const [state, action, pending] = useActionState(savePriorGpa, null);

  // Submit without React's form reset, so what was typed stays put.
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor="priorGpa">Cumulative GPA before this semester</Label>
          <Input
            id="priorGpa"
            name="priorGpa"
            type="number"
            inputMode="decimal"
            min={0}
            max={6}
            step={0.01}
            defaultValue={gpa ?? ""}
            placeholder="e.g. 3.42"
            className="w-40"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="priorCredits">Graded credits it covers</Label>
          <Input
            id="priorCredits"
            name="priorCredits"
            type="number"
            inputMode="numeric"
            min={1}
            max={400}
            step={1}
            defaultValue={credits ?? ""}
            placeholder="e.g. 60"
            className="w-40"
          />
        </div>
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
        {state && (
          <span
            role={state.ok ? "status" : "alert"}
            className={cn("text-xs", state.ok ? "text-emerald-700 dark:text-emerald-400" : "text-destructive")}
          >
            {state.message}
          </span>
        )}
      </div>
    </form>
  );
}
