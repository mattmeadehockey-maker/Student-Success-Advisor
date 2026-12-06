"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import type { ActionResult } from "@/features/courses/actions";
import { changePassword, deleteMyAccount } from "@/shared/auth/account-actions";
import { cn } from "@/shared/lib/utils";

function Message({ state }: { state: ActionResult | null }) {
  if (!state) return null;
  return (
    <p
      role={state.ok ? "status" : "alert"}
      className={cn("text-xs", state.ok ? "text-emerald-700 dark:text-emerald-400" : "text-destructive")}
    >
      {state.message}
    </p>
  );
}

/** Submit without React's automatic form reset, then clear the boxes only once the action worked. */
function useGuardedForm(action: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    startTransition(() => action(fd));
  };
}

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState(
    async (prev: ActionResult | null, fd: FormData) => changePassword(prev, fd),
    null,
  );
  const submit = useGuardedForm(action);
  return (
    <form onSubmit={submit} className="max-w-sm space-y-3" autoComplete="off">
      <div className="space-y-1">
        <Label htmlFor="currentPassword">Current password</Label>
        <Input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required />
      </div>
      <div className="space-y-1">
        <Label htmlFor="newPassword">New password</Label>
        <Input id="newPassword" name="newPassword" type="password" autoComplete="new-password" required />
        <p className="text-xs text-muted-foreground">At least 8 characters.</p>
      </div>
      <div className="space-y-1">
        <Label htmlFor="confirm">Confirm new password</Label>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Change password"}
        </Button>
        <Message state={pending ? null : state} />
      </div>
    </form>
  );
}

export function DeleteAccountForm() {
  const [state, action, pending] = useActionState(
    async (prev: ActionResult | null, fd: FormData) => deleteMyAccount(prev, fd),
    null,
  );
  const [understood, setUnderstood] = useState(false);
  const submit = useGuardedForm(action);
  return (
    <form onSubmit={submit} className="max-w-sm space-y-3" autoComplete="off">
      <div className="space-y-1">
        <Label htmlFor="deletePassword">Your password</Label>
        <Input id="deletePassword" name="currentPassword" type="password" autoComplete="current-password" required />
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          name="understood"
          value="yes"
          checked={understood}
          onChange={(e) => setUnderstood(e.target.checked)}
          className="mt-0.5"
        />
        <span>I understand this permanently deletes my account, courses, grades, syllabi and saved keys.</span>
      </label>
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" variant="destructive" disabled={pending || !understood}>
          {pending ? "Deleting…" : "Delete my account and data"}
        </Button>
        <Message state={pending ? null : state} />
      </div>
    </form>
  );
}
