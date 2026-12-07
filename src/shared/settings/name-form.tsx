"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import type { ActionResult } from "@/features/courses/actions";
import { updateName } from "@/shared/auth/account-actions";
import { NAME_MAX } from "@/shared/auth/validate";
import { cn } from "@/shared/lib/utils";

/** First and last name boxes with a Save button. Used on Settings → Account and in the Home banner. */
export function NameForm({
  firstName,
  lastName,
  compact = false,
}: {
  firstName: string | null;
  lastName: string | null;
  compact?: boolean;
}) {
  const [state, action, pending] = useActionState(
    async (prev: ActionResult | null, fd: FormData) => updateName(prev, fd),
    null,
  );
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
  return (
    <form onSubmit={submit} className="space-y-3" aria-busy={pending}>
      <div className={cn("grid gap-3 sm:grid-cols-2", !compact && "max-w-md")}>
        <div className="space-y-1">
          <Label htmlFor="firstName">First name</Label>
          <Input
            id="firstName"
            name="firstName"
            defaultValue={firstName ?? ""}
            autoComplete="given-name"
            maxLength={NAME_MAX}
            required
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="lastName">Last name</Label>
          <Input
            id="lastName"
            name="lastName"
            defaultValue={lastName ?? ""}
            autoComplete="family-name"
            maxLength={NAME_MAX}
            required
          />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Save name"}
        </Button>
        {state && !pending && (
          <p
            role={state.ok ? "status" : "alert"}
            className={cn("text-xs", state.ok ? "text-emerald-700 dark:text-emerald-400" : "text-destructive")}
          >
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
