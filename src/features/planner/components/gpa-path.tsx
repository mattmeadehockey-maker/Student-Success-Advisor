"use client";

import { useState } from "react";
import { Input } from "@/shared/ui/input";
import { gpaPath, type CumulativeBase } from "@/features/planner/lib/next";

/** Text to a number; empty or not a number gives NaN so the path reports it. */
const toNumber = (text: string) => (text.trim() === "" ? Number.NaN : Number(text));

/**
 * The term GPA needed to reach a target cumulative GPA. The two numbers are typed here and are not
 * saved anywhere; they only drive the sum shown below them.
 */
export function GpaPath({ base, top }: { base: CumulativeBase; top: number }) {
  const [target, setTarget] = useState("");
  const [credits, setCredits] = useState("");
  const ready = target.trim() !== "" && credits.trim() !== "";
  const path = ready ? gpaPath(base, toNumber(target), toNumber(credits), top) : null;

  return (
    <div className="space-y-3">
      <p className="text-muted-foreground">
        {base.gpa === null ? (
          "You have no graded credits yet, so the path starts from zero."
        ) : (
          <>
            Your cumulative GPA is <strong className="text-foreground">{base.gpa.toFixed(2)}</strong> over{" "}
            {base.credits} credits, as of today&apos;s grades.
          </>
        )}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="gpa-target" className="label-caps">
            Target cumulative GPA
          </label>
          <Input
            id="gpa-target"
            inputMode="decimal"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder={`e.g. ${Math.min(top, Math.max(0, (base.gpa ?? top - 0.5) + 0.2)).toFixed(2)}`}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="gpa-credits" className="label-caps">
            Credits you still plan to take
          </label>
          <Input
            id="gpa-credits"
            inputMode="numeric"
            value={credits}
            onChange={(e) => setCredits(e.target.value)}
            placeholder="e.g. 60"
          />
        </div>
      </div>

      <div aria-live="polite" className="min-h-10">
        {path === null && (
          <p className="text-muted-foreground">Enter both numbers to see the semester GPA you would need.</p>
        )}
        {path?.status === "invalid" && <p className="text-destructive">{path.message}</p>}
        {path?.status === "reachable" && (
          <p className="text-base">
            You would need a semester GPA of <strong className="figure text-lg">{path.needed.toFixed(2)}</strong> across
            those credits. Straight {top.toFixed(2)}s would take you to {path.best.toFixed(2)}.
          </p>
        )}
        {path?.status === "secure" && (
          <p className="text-base">
            You would reach that target with <strong>any</strong> grades in those credits. Even a 0.00 leaves you at or
            above it.
          </p>
        )}
        {path?.status === "out-of-reach" && (
          <p className="text-base">
            That target is out of reach over those credits: it needs a semester GPA of {path.needed.toFixed(2)}, and the
            most you can earn is {top.toFixed(2)}, which gets you to <strong>{path.best.toFixed(2)}</strong>.
          </p>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Nothing you type here is saved. It uses your cumulative GPA today, including the earlier GPA from Settings.
      </p>
    </div>
  );
}
