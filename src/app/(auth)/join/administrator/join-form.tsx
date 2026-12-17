"use client";

import { useActionState } from "react";
import { joinAdministrator, type JoinAdminState } from "@/shared/institution/join-admin-actions";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

export function JoinAdminForm({ code }: { code: string }) {
  const [state, run, pending] = useActionState<JoinAdminState, FormData>(joinAdministrator, null);
  return (
    <form action={run} className="space-y-3" aria-busy={pending}>
      <input type="hidden" name="code" value={code} />
      <label className="grid gap-1 text-sm">
        Password
        <Input name="password" type="password" autoComplete="new-password" required minLength={8} />
      </label>
      <label className="grid gap-1 text-sm">
        Confirm password
        <Input name="confirm" type="password" autoComplete="new-password" required minLength={8} />
      </label>
      <label className="flex items-start gap-2 text-xs text-muted-foreground">
        <input type="checkbox" name="terms" value="yes" required className="mt-0.5" />
        <span>
          I accept the{" "}
          <a href="/terms" target="_blank" className="underline underline-offset-4">
            terms
          </a>{" "}
          and will use this account only to advise students of my own institution.
        </span>
      </label>
      {state && (
        <p role="alert" className="text-xs text-destructive">
          {state.message}
        </p>
      )}
      <Button type="submit" disabled={pending} className="w-full">
        Create account
      </Button>
    </form>
  );
}
