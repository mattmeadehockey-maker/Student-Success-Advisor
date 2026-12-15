"use client";

import { useActionState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { setupCanvas, setupSso, setupWorkday, type SetupState } from "@/shared/institution/setup-actions";

/** Which institution the form is for: an admin names it, an institution IT contact holds a link token. Never both. */
export type Who = { institutionId: string; token?: undefined } | { token: string; institutionId?: undefined };

function Who({ who }: { who: Who }) {
  return who.token ? (
    <input type="hidden" name="token" value={who.token} />
  ) : (
    <input type="hidden" name="institutionId" value={who.institutionId} />
  );
}

function Outcome({ state }: { state: SetupState }) {
  if (!state) return null;
  return (
    <p role={state.ok ? "status" : "alert"} className={`text-xs ${state.ok ? "" : "text-destructive"}`}>
      {state.message}
    </p>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1 text-xs text-muted-foreground">
      {label}
      {children}
    </label>
  );
}

export function SsoSettings({
  who,
  current,
}: {
  who: Who;
  current: { tenantId: string; clientId: string; advisorGroupId: string; secretSet: boolean } | null;
}) {
  const [state, run, pending] = useActionState<SetupState, FormData>(setupSso, null);
  return (
    <form action={run} className="space-y-2">
      <Who who={who} />
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Directory (tenant) id">
          <Input name="tenantId" required defaultValue={current?.tenantId ?? ""} className="w-72" />
        </Field>
        <Field label="Application (client) id">
          <Input name="clientId" required defaultValue={current?.clientId ?? ""} className="w-72" />
        </Field>
        <Field label={`Client secret value${current?.secretSet ? " (saved; paste to replace)" : ""}`}>
          <Input name="clientSecret" type="password" autoComplete="off" className="w-64" />
        </Field>
        <Field label="Advisor group id (optional)">
          <Input name="advisorGroupId" defaultValue={current?.advisorGroupId ?? ""} className="w-72" />
        </Field>
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>
      <Outcome state={state} />
    </form>
  );
}

export function CanvasSettings({ who, baseUrl }: { who: Who; baseUrl: string }) {
  const [state, run, pending] = useActionState<SetupState, FormData>(setupCanvas, null);
  return (
    <form action={run} className="space-y-2">
      <Who who={who} />
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Canvas address">
          <Input
            name="baseUrl"
            required
            defaultValue={baseUrl}
            placeholder="https://school.instructure.com"
            className="w-72"
          />
        </Field>
        <Button type="submit" size="sm" disabled={pending}>
          Save
        </Button>
      </div>
      <Outcome state={state} />
    </form>
  );
}

export function WorkdaySettings({
  who,
  current,
}: {
  who: Who;
  current: { reportUrl: string; username: string; studentParam: string; secretSet: boolean; status: string } | null;
}) {
  const [state, run, pending] = useActionState<SetupState, FormData>(setupWorkday, null);
  return (
    <form action={run} className="space-y-2">
      <Who who={who} />
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Report address (read-only report)">
          <Input name="reportUrl" required defaultValue={current?.reportUrl ?? ""} className="w-96" />
        </Field>
        <Field label="Integration user">
          <Input name="username" required defaultValue={current?.username ?? ""} className="w-48" />
        </Field>
        <Field label={`Password${current?.secretSet ? " (saved; paste to replace)" : ""}`}>
          <Input name="password" type="password" autoComplete="off" className="w-48" />
        </Field>
        <Field label="Student prompt name">
          <Input name="studentParam" defaultValue={current?.studentParam ?? "Student"} className="w-36" />
        </Field>
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Testing…" : "Save and test"}
        </Button>
      </div>
      {current && <p className="text-xs text-muted-foreground">Last check: {current.status}</p>}
      <Outcome state={state} />
    </form>
  );
}
