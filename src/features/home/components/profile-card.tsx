"use client";

import { useActionState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { nativeSelectClass } from "@/shared/ui/native-select";
import type { ActionResult } from "@/features/courses/actions";
import { saveProfileAnswers, skipProfileCard } from "@/features/home/actions";
import { CLASS_YEAR_LABELS, HEARD_FROM_LABELS } from "@/features/home/lib/profile";

/** A short, optional card on Home after sign-up. Answering or skipping closes it for good. */
export function ProfileCard() {
  const [state, run, pending] = useActionState<ActionResult | null, FormData>(saveProfileAnswers, null);
  const [skipping, startSkip] = useTransition();

  return (
    <section aria-label="About you" className="mb-4 shrink-0 rounded-lg border bg-card p-4">
      <h2 className="text-sm font-medium">
        Tell us a little about you <span className="font-normal text-muted-foreground">· optional</span>
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        This helps the person running the site see who it&apos;s useful for. Only they can see your answers; skip
        anything you like.
      </p>
      <form action={run} className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs">
          <span className="block">School</span>
          <Input name="school" maxLength={80} autoComplete="off" className="h-8" />
        </label>
        <label className="space-y-1 text-xs">
          <span className="block">Year</span>
          <select name="classYear" defaultValue="" className={`${nativeSelectClass} h-8 w-full`}>
            <option value="">Prefer not to say</option>
            {Object.entries(CLASS_YEAR_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs">
          <span className="block">Major</span>
          <Input name="major" maxLength={80} autoComplete="off" className="h-8" />
        </label>
        <label className="space-y-1 text-xs">
          <span className="block">Expected graduation</span>
          <Input
            name="expectedGraduation"
            maxLength={30}
            placeholder="e.g. May 2028"
            autoComplete="off"
            className="h-8"
          />
        </label>
        <label className="space-y-1 text-xs">
          <span className="block">How did you hear about this?</span>
          <select name="heardFrom" defaultValue="" className={`${nativeSelectClass} h-8 w-full`}>
            <option value="">Prefer not to say</option>
            {Object.entries(HEARD_FROM_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs">
          <span className="block">Anything to add?</span>
          <Input name="heardFromNote" maxLength={120} autoComplete="off" className="h-8" />
        </label>
        <div className="flex items-center gap-2 sm:col-span-2">
          <Button type="submit" size="sm" disabled={pending || skipping}>
            {pending ? "Saving…" : "Save"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pending || skipping}
            onClick={() => startSkip(async () => void (await skipProfileCard()))}
          >
            No thanks
          </Button>
          {state && !state.ok && <span className="text-xs text-destructive">{state.message}</span>}
        </div>
      </form>
    </section>
  );
}
