"use client";

import { useActionState } from "react";
import { joinAsAdvisor, type AdvisorJoinState } from "@/shared/institution/advisor-join-actions";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

export function AdvisorJoinForm({ institutionId }: { institutionId: string }) {
  const [state, run, pending] = useActionState<AdvisorJoinState, FormData>(joinAsAdvisor, null);
  return (
    <form action={run} className="space-y-3" aria-busy={pending}>
      <input type="hidden" name="institutionId" value={institutionId} />
      <label className="grid gap-1 text-sm">
        Your institution email
        <Input name="email" type="email" autoComplete="email" required />
      </label>
      <label className="grid gap-1 text-sm">
        Password
        <Input name="password" type="password" autoComplete="new-password" required minLength={8} />
      </label>
      {state && (
        <p role="alert" className="text-xs text-destructive">
          {state.message}
        </p>
      )}
      <Button type="submit" disabled={pending} className="w-full">
        Ask to join
      </Button>
    </form>
  );
}
