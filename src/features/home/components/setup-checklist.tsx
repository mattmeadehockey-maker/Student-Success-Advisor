"use client";

import { CheckCircle2, Circle } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { hideSetupChecklist } from "@/features/courses/actions";
import { nextStep, type SetupStep } from "@/features/home/lib/setup";
import { cn } from "@/shared/lib/utils";

/** The first-run steps for a new account. It disappears once every step is done, or when closed. */
export function SetupChecklist({ steps, doneCount }: { steps: SetupStep[]; doneCount: number }) {
  const [pending, startTransition] = useTransition();
  const next = nextStep(steps);

  return (
    <section aria-label="Getting started" className="mb-4 shrink-0 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium">
          Getting started{" "}
          <span className="font-normal text-muted-foreground">
            · {doneCount} of {steps.length} done
          </span>
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={pending}
          onClick={() => startTransition(async () => void (await hideSetupChecklist()))}
        >
          Hide this
        </Button>
      </div>
      <ol className="mt-2 space-y-1.5">
        {steps.map((s) => (
          <li key={s.key} className="flex items-start gap-2 text-sm">
            {s.done ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-label="Done" />
            ) : (
              <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label="Not done yet" />
            )}
            <div className={cn(s.done && "text-muted-foreground")}>
              <Link
                href={s.href}
                className={cn("font-medium underline-offset-4 hover:underline", s.done && "line-through")}
                aria-current={s === next ? "step" : undefined}
              >
                {s.title}
              </Link>
              {!s.done && <span className="text-muted-foreground"> — {s.detail}</span>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
