"use client";

import { X } from "lucide-react";
import { useTransition } from "react";
import { hideSetupChecklist } from "@/features/courses/actions";
import { reopenSetup } from "@/features/home/onboarding-actions";
import { Button } from "@/shared/ui/button";

/** After "Skip for now": how far the quick setup got, with Continue. It can be closed for good. */
export function SetupBar({ done, total, next }: { done: number; total: number; next: string }) {
  const [pending, start] = useTransition();
  return (
    <div className="mx-auto mb-4 flex w-full max-w-3xl flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-primary/25 bg-accent px-4 py-2.5 text-sm">
      <p className="min-w-0 flex-1 basis-56">
        <span className="font-medium">Finish setup</span> · {done} of {total} done. Next: {next}
      </p>
      <div
        className="h-1.5 w-28 overflow-hidden rounded-full bg-primary/15"
        role="progressbar"
        aria-label="Setup progress"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${(done / total) * 100}%` }} />
      </div>
      <form action={reopenSetup}>
        <Button type="submit" size="sm">
          Continue
        </Button>
      </form>
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => void (await hideSetupChecklist()))}
        className="rounded-full p-2 text-muted-foreground hover:text-foreground"
        aria-label="Hide setup for good"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
