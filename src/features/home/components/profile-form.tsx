"use client";

import { useActionState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { nativeSelectClass } from "@/shared/ui/native-select";
import type { ActionResult } from "@/features/courses/actions";
import { saveProfileAnswers } from "@/features/home/actions";
import { CLASS_YEAR_LABELS, HEARD_FROM_LABELS, type ProfileInput } from "@/features/home/lib/profile";

/** The optional "about you" answers, always editable in Settings → Account. */
export function ProfileForm({ initial }: { initial: ProfileInput }) {
  const [state, run, pending] = useActionState<ActionResult | null, FormData>(saveProfileAnswers, null);

  return (
    <div>
      <form action={run} className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs">
          <span className="block">School</span>
          <Input name="school" defaultValue={initial.school ?? ""} maxLength={80} autoComplete="off" className="h-8" />
        </label>
        <label className="space-y-1 text-xs">
          <span className="block">Year</span>
          <select name="classYear" defaultValue={initial.classYear ?? ""} className={`${nativeSelectClass} h-8 w-full`}>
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
          <Input name="major" defaultValue={initial.major ?? ""} maxLength={80} autoComplete="off" className="h-8" />
        </label>
        <label className="space-y-1 text-xs">
          <span className="block">Expected graduation</span>
          <Input
            name="expectedGraduation"
            defaultValue={initial.expectedGraduation ?? ""}
            maxLength={30}
            placeholder="e.g. May 2028"
            autoComplete="off"
            className="h-8"
          />
        </label>
        <label className="space-y-1 text-xs">
          <span className="block">How did you hear about this?</span>
          <select name="heardFrom" defaultValue={initial.heardFrom ?? ""} className={`${nativeSelectClass} h-8 w-full`}>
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
          <Input
            name="heardFromNote"
            defaultValue={initial.heardFromNote ?? ""}
            maxLength={120}
            autoComplete="off"
            className="h-8"
          />
        </label>
        <div className="flex items-center gap-2 sm:col-span-2">
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "Saving…" : "Save"}
          </Button>
          {state && (
            <span role="status" className={state.ok ? "text-xs text-muted-foreground" : "text-xs text-destructive"}>
              {state.message}
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
