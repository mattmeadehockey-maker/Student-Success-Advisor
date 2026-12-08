"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { saveDegreeGoals } from "@/features/courses/actions";
import { DEFAULT_HONORS, type HonorLevel } from "@/shared/gpa";
import { cn } from "@/shared/lib/utils";

const KEYS = ["cum", "magna", "summa"] as const;

/** Honors GPA cutoffs and credits to graduate. Leave the cutoffs empty to use the suggested ones. */
export function DegreeGoalsForm({
  honors,
  creditsRequired,
}: {
  honors: readonly HonorLevel[] | null;
  creditsRequired: number | null;
}) {
  const [state, action, pending] = useActionState(saveDegreeGoals, null);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        {DEFAULT_HONORS.map((d, i) => (
          <div key={d.label} className="space-y-1">
            <Label htmlFor={`honors-${KEYS[i]}`}>{d.label} (minimum GPA)</Label>
            <Input
              id={`honors-${KEYS[i]}`}
              name={KEYS[i]}
              type="number"
              inputMode="decimal"
              min={0}
              max={4.5}
              step={0.01}
              defaultValue={honors?.[i]?.minGpa ?? ""}
              placeholder={d.minGpa.toFixed(2)}
              className="w-40"
            />
          </div>
        ))}
        <div className="space-y-1">
          <Label htmlFor="creditsRequired">Credits to graduate</Label>
          <Input
            id="creditsRequired"
            name="creditsRequired"
            type="number"
            inputMode="numeric"
            min={1}
            max={400}
            step={1}
            defaultValue={creditsRequired ?? ""}
            placeholder="e.g. 120"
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
