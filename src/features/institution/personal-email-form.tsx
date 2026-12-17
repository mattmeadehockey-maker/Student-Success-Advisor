"use client";

import { useActionState } from "react";
import { clearPersonalEmail, savePersonalEmail, type PersonalState } from "@/shared/auth/personal-actions";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

export function PersonalEmailForm({ current, confirmed }: { current: string | null; confirmed: boolean }) {
  const [state, run, pending] = useActionState<PersonalState, FormData>(savePersonalEmail, null);
  return (
    <div className="space-y-2">
      {current && (
        <p className="text-sm">
          {current}{" "}
          <span className="text-xs text-muted-foreground">
            {confirmed ? "confirmed" : "waiting for you to confirm it"}
          </span>
        </p>
      )}
      <form action={run} className="flex flex-wrap items-end gap-2">
        <Input
          name="email"
          type="email"
          required
          placeholder="you@gmail.com"
          className="h-8 w-64"
          aria-label="Personal email"
        />
        <Button type="submit" size="sm" disabled={pending}>
          {current ? "Change" : "Save"}
        </Button>
        {state && <span className={state.ok ? "text-xs" : "text-xs text-destructive"}>{state.message}</span>}
      </form>
      {current && (
        <form action={clearPersonalEmail}>
          <Button type="submit" size="xs" variant="outline">
            Remove
          </Button>
        </form>
      )}
    </div>
  );
}
