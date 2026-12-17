"use client";

import { useActionState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import {
  ownerApproveRequest,
  ownerDeclineRequest,
  ownerInviteAdministrator,
  type InstitutionResult,
} from "@/shared/institution/admin-actions";

function Result({ state }: { state: InstitutionResult }) {
  if (!state) return null;
  return (
    <div role={state.ok ? "status" : "alert"} className="space-y-1 text-xs">
      <p className={state.ok ? "text-foreground" : "text-destructive"}>{state.message}</p>
      {state.secret && (
        <code className="block rounded bg-muted px-2 py-1 font-mono text-sm break-all select-all">{state.secret}</code>
      )}
    </div>
  );
}

export function ApproveForm({ requestId, seats }: { requestId: string; seats: number | null }) {
  const [state, run, pending] = useActionState<InstitutionResult, FormData>(ownerApproveRequest, null);
  return (
    <form action={run} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="requestId" value={requestId} />
      <label className="grid gap-1 text-xs text-muted-foreground">
        Seats
        <Input name="seats" type="number" min={1} defaultValue={seats ?? ""} className="h-8 w-24" />
      </label>
      <Button type="submit" size="sm" disabled={pending}>
        Approve
      </Button>
      <Result state={state} />
    </form>
  );
}

export function DeclineForm({ requestId }: { requestId: string }) {
  const [state, run, pending] = useActionState<InstitutionResult, FormData>(ownerDeclineRequest, null);
  return (
    <form action={run} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="requestId" value={requestId} />
      <label className="grid gap-1 text-xs text-muted-foreground">
        Note (optional, private)
        <Input name="note" className="h-8 w-56" />
      </label>
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        Decline
      </Button>
      <Result state={state} />
    </form>
  );
}

export function InviteAdministratorForm({ institutionId, email }: { institutionId: string; email: string }) {
  const [state, run, pending] = useActionState<InstitutionResult, FormData>(ownerInviteAdministrator, null);
  return (
    <form action={run} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="institutionId" value={institutionId} />
      <label className="grid gap-1 text-xs text-muted-foreground">
        Primary Administrator&apos;s email
        <Input name="email" type="email" required defaultValue={email} className="h-8 w-64" />
      </label>
      <Button type="submit" size="sm" disabled={pending}>
        Email invite
      </Button>
      <Result state={state} />
    </form>
  );
}
