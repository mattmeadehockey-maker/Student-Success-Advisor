"use client";

import { useActionState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import {
  approveAdvisor,
  declineAdvisor,
  inviteCoAdministrator,
  confirmGraduating,
  markStudentLeft,
  setStudentGraduation,
  setStudentLeave,
  makeStudentInvite,
  removeAiKey,
  removeStaffMember,
  removeStudent,
  requestMoreSeats,
  saveAiSettings,
  testAiKey,
  type ConsoleResult,
} from "@/shared/institution/console-actions";

type Action = (prev: ConsoleResult, fd: FormData) => Promise<ConsoleResult>;

function Result({ state }: { state: ConsoleResult }) {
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

/** A one-button form that posts hidden fields (Approve, Decline, Remove...). */
function ButtonForm({
  action,
  fields,
  label,
  variant = "default",
  confirm,
}: {
  action: Action;
  fields: Record<string, string>;
  label: string;
  variant?: "default" | "outline";
  confirm?: string;
}) {
  const [state, run, pending] = useActionState<ConsoleResult, FormData>(action, null);
  return (
    <form
      action={run}
      className="inline-flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <Button type="submit" size="sm" variant={variant} disabled={pending}>
        {label}
      </Button>
      <Result state={state} />
    </form>
  );
}

export const ApproveButton = ({ accountId }: { accountId: string }) => (
  <ButtonForm action={approveAdvisor} fields={{ accountId }} label="Approve" />
);
export const DeclineButton = ({ accountId }: { accountId: string }) => (
  <ButtonForm
    action={declineAdvisor}
    fields={{ accountId }}
    label="Decline"
    variant="outline"
    confirm="Decline this request?"
  />
);
export const RemoveStaffButton = ({ accountId }: { accountId: string }) => (
  <ButtonForm
    action={removeStaffMember}
    fields={{ accountId }}
    label="Remove"
    variant="outline"
    confirm="Remove this person from your institution?"
  />
);
export const RemoveStudentButton = ({ studentId }: { studentId: string }) => (
  <ButtonForm
    action={removeStudent}
    fields={{ studentId }}
    label="Remove"
    variant="outline"
    confirm="Remove this student? They keep their account but lose the institution's coverage."
  />
);
export const LeftButton = ({ studentId }: { studentId: string }) => (
  <ButtonForm
    action={markStudentLeft}
    fields={{ studentId }}
    label="Left"
    variant="outline"
    confirm="Mark this student as having left? Their seat is freed now and their account is deleted in 30 days."
  />
);
export const ConfirmGraduatesButton = ({ studentIds, label }: { studentIds: string[]; label: string }) => (
  <ButtonForm
    action={confirmGraduating}
    fields={{ studentId: studentIds.join(",") }}
    label={label}
    confirm="Close these accounts? Their seats are freed now and each account is deleted in 30 days."
  />
);
export function GraduationDateForm({ studentId, date }: { studentId: string; date: string }) {
  const [state, run, pending] = useActionState<ConsoleResult, FormData>(setStudentGraduation, null);
  return (
    <form action={run} className="inline-flex flex-wrap items-center gap-2">
      <input type="hidden" name="studentId" value={studentId} />
      <Input type="date" name="date" defaultValue={date} aria-label="Graduation date" className="h-8 w-auto" />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        Save date
      </Button>
      <Result state={state} />
    </form>
  );
}
export const LeaveButton = ({ studentId, on }: { studentId: string; on: boolean }) => (
  <ButtonForm
    action={setStudentLeave}
    fields={{ studentId, on: on ? "yes" : "no" }}
    label={on ? "On leave" : "Returned"}
    variant="outline"
  />
);
export const RequestSeatsButton = () => (
  <ButtonForm action={requestMoreSeats} fields={{}} label="Request more seats" variant="outline" />
);
export const TestKeyButton = () => <ButtonForm action={testAiKey} fields={{}} label="Test the key" variant="outline" />;
export const RemoveKeyButton = () => (
  <ButtonForm
    action={removeAiKey}
    fields={{}}
    label="Remove the key"
    variant="outline"
    confirm="Remove the AI key? The Advisor turns off for your students."
  />
);

export function InviteAdminForm() {
  const [state, run, pending] = useActionState<ConsoleResult, FormData>(inviteCoAdministrator, null);
  return (
    <form action={run} className="flex flex-wrap items-end gap-2">
      <label className="grid gap-1 text-xs text-muted-foreground">
        Invite an Administrator by email
        <Input name="email" type="email" required className="h-8 w-64" />
      </label>
      <Button type="submit" size="sm" disabled={pending}>
        Send invite
      </Button>
      <Result state={state} />
    </form>
  );
}

export function StudentInviteForm() {
  const [state, run, pending] = useActionState<ConsoleResult, FormData>(makeStudentInvite, null);
  return (
    <form action={run} className="flex flex-wrap items-end gap-2">
      <label className="grid gap-1 text-xs text-muted-foreground">
        Good for (days)
        <Input name="days" type="number" min={1} max={90} defaultValue={30} className="h-8 w-24" />
      </label>
      <Button type="submit" size="sm" disabled={pending}>
        Make a student code
      </Button>
      <Result state={state} />
    </form>
  );
}

export function AiSettingsForm({ cap, keySet }: { cap: number; keySet: boolean }) {
  const [state, run, pending] = useActionState<ConsoleResult, FormData>(saveAiSettings, null);
  return (
    <form action={run} className="space-y-3">
      <label className="grid gap-1 text-xs text-muted-foreground">
        {keySet ? "Replace the Gemini key (leave empty to keep it)" : "Gemini API key"}
        <Input name="apiKey" type="password" autoComplete="off" className="h-8 max-w-md" />
      </label>
      <label className="flex items-start gap-2 text-xs text-muted-foreground">
        <input type="checkbox" name="paid" value="yes" className="mt-0.5" />
        This key is on a paid Google plan (billing turned on). Your institution pays for its students&apos; AI use.
      </label>
      <label className="grid gap-1 text-xs text-muted-foreground">
        Monthly requests per student
        <Input name="monthlyCap" type="number" min={1} defaultValue={cap} className="h-8 w-28" />
      </label>
      <Button type="submit" size="sm" disabled={pending}>
        Save
      </Button>
      <Result state={state} />
    </form>
  );
}
