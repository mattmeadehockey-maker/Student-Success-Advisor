"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { saveCreditsRequired } from "@/features/courses/actions";
import { cn } from "@/shared/lib/utils";

/** The total credits your degree needs, graded and pass/fail together. The GPA tab compares it with credits earned. */
export function CreditsForm({ creditsRequired }: { creditsRequired: number | null }) {
  const [state, action, pending] = useActionState(saveCreditsRequired, null);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
      <div className="space-y-1">
        <Label htmlFor="creditsRequired">Total credits to graduate</Label>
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
    </form>
  );
}
