"use client";

import { useActionState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { nativeSelectClass } from "@/shared/ui/native-select";
import {
  adminAddAdvisor,
  adminCreateSchool,
  adminCreateSchoolInvite,
  adminEndLicense,
  adminRemoveAdvisor,
  adminRemoveSchoolAiKey,
  adminRemoveSso,
  adminMoveStudentToSchool,
  adminRemoveStudentFromSchool,
  adminSetCapacity,
  adminSetSchoolAiKey,
  adminSetAdvisorView,
  type SchoolResult,
} from "@/shared/school/admin-actions";

function Result({ state }: { state: SchoolResult }) {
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

export function CreateSchoolForm() {
  const [state, run, pending] = useActionState<SchoolResult, FormData>(adminCreateSchool, null);
  return (
    <form action={run} className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-xs text-muted-foreground">
          School name
          <Input name="name" required maxLength={120} placeholder="Babson College" className="w-64" />
        </label>
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Adding…" : "Add school"}
        </Button>
      </div>
      <Result state={state} />
    </form>
  );
}

export function AdvisorViewForm({ schoolId, on }: { schoolId: string; on: boolean }) {
  const [state, run, pending] = useActionState<SchoolResult, FormData>(adminSetAdvisorView, null);
  return (
    <form action={run} className="space-y-2">
      <input type="hidden" name="schoolId" value={schoolId} />
      <input type="hidden" name="on" value={on ? "no" : "yes"} />
      {!on && (
        <label className="flex items-start gap-2 text-xs">
          <input type="checkbox" name="agreement" value="yes" className="mt-0.5" />
          <span>The data agreement with this school is signed, and students have been told what advisors see.</span>
        </label>
      )}
      <Button type="submit" size="sm" variant={on ? "outline" : "default"} disabled={pending}>
        {on ? "Turn the advisor view off" : "Turn the advisor view on"}
      </Button>
      <Result state={state} />
    </form>
  );
}

export function SchoolInviteForm({ schoolId }: { schoolId: string }) {
  const [state, run, pending] = useActionState<SchoolResult, FormData>(adminCreateSchoolInvite, null);
  return (
    <form action={run} className="space-y-2">
      <input type="hidden" name="schoolId" value={schoolId} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-xs text-muted-foreground">
          Who it&apos;s for
          <Input name="label" maxLength={60} placeholder="Pilot student" className="h-8 w-44" />
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          Days
          <Input name="days" type="number" min={1} max={90} defaultValue={30} className="h-8 w-20" />
        </label>
        <Button type="submit" size="sm" disabled={pending}>
          Make invite code
        </Button>
      </div>
      <Result state={state} />
    </form>
  );
}

export function AddAdvisorForm({ schoolId }: { schoolId: string }) {
  const [state, run, pending] = useActionState<SchoolResult, FormData>(adminAddAdvisor, null);
  return (
    <form action={run} className="space-y-2">
      <input type="hidden" name="schoolId" value={schoolId} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-xs text-muted-foreground">
          Advisor&apos;s username or email
          <Input name="login" required className="h-8 w-64" />
        </label>
        <Button type="submit" size="sm" disabled={pending}>
          Make advisor
        </Button>
      </div>
      <Result state={state} />
    </form>
  );
}

export function RemoveAdvisorButton({ accountId }: { accountId: string }) {
  const [state, run, pending] = useActionState<SchoolResult, FormData>(adminRemoveAdvisor, null);
  return (
    <form action={run}>
      <input type="hidden" name="accountId" value={accountId} />
      <Button type="submit" size="sm" variant="ghost" disabled={pending}>
        Remove
      </Button>
      <Result state={state} />
    </form>
  );
}

export function EndLicenseForm({ schoolId, name }: { schoolId: string; name: string }) {
  const [state, run, pending] = useActionState<SchoolResult, FormData>(adminEndLicense, null);
  return (
    <form action={run} className="space-y-2">
      <input type="hidden" name="schoolId" value={schoolId} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-xs text-muted-foreground">
          Type &ldquo;{name}&rdquo; to end the license
          <Input name="confirm" className="h-8 w-64" />
        </label>
        <Button type="submit" size="sm" variant="destructive" disabled={pending}>
          End license
        </Button>
      </div>
      <Result state={state} />
    </form>
  );
}

export function CapacityForm({
  schoolId,
  seatLimit,
  emailDomains,
}: {
  schoolId: string;
  seatLimit: number | null;
  emailDomains: string | null;
}) {
  const [state, run, pending] = useActionState<SchoolResult, FormData>(adminSetCapacity, null);
  return (
    <form action={run} className="space-y-2">
      <input type="hidden" name="schoolId" value={schoolId} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-xs text-muted-foreground">
          Seat limit (blank = none)
          <Input name="seatLimit" type="number" min={0} defaultValue={seatLimit ?? ""} className="w-32" />
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          Email domains
          <Input name="emailDomains" defaultValue={emailDomains ?? ""} placeholder="babson.edu" className="w-56" />
        </label>
        <Button type="submit" size="sm" disabled={pending}>
          Save
        </Button>
      </div>
      <Result state={state} />
    </form>
  );
}

export function SchoolAiKeyForm({
  schoolId,
  keySet,
  monthlyCap,
}: {
  schoolId: string;
  keySet: boolean;
  monthlyCap: number | null;
}) {
  const [state, run, pending] = useActionState<SchoolResult, FormData>(adminSetSchoolAiKey, null);
  const [rem, runRemove, removing] = useActionState<SchoolResult, FormData>(adminRemoveSchoolAiKey, null);
  return (
    <div className="space-y-2">
      <form action={run} className="space-y-2">
        <input type="hidden" name="schoolId" value={schoolId} />
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-xs text-muted-foreground">
            Gemini key {keySet ? "(saved; paste to replace)" : ""}
            <Input name="apiKey" type="password" autoComplete="off" className="w-64" />
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            Requests per student per month
            <Input
              name="monthlyCap"
              type="number"
              min={1}
              defaultValue={monthlyCap ?? ""}
              placeholder="300"
              className="w-32"
            />
          </label>
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "Checking…" : "Save"}
          </Button>
        </div>
        <Result state={state} />
      </form>
      {keySet && (
        <form action={runRemove}>
          <input type="hidden" name="schoolId" value={schoolId} />
          <Button type="submit" size="sm" variant="outline" disabled={removing}>
            Remove the key
          </Button>
          <Result state={rem} />
        </form>
      )}
    </div>
  );
}

/** On a person's row: put an individual into a school, or take them out of theirs. */
export function MoveToSchoolForm({
  studentId,
  current,
  schools,
}: {
  studentId: string;
  current: { id: string; name: string } | null;
  schools: { id: string; name: string }[];
}) {
  const [moveState, move, moving] = useActionState<SchoolResult, FormData>(adminMoveStudentToSchool, null);
  const [removeState, remove, removing] = useActionState<SchoolResult, FormData>(adminRemoveStudentFromSchool, null);
  if (current) {
    return (
      <form action={remove} className="space-y-1">
        <input type="hidden" name="studentId" value={studentId} />
        <p className="text-sm">In {current.name}.</p>
        <Button type="submit" size="sm" variant="outline" disabled={removing}>
          {removing ? "Removing…" : "Remove from school"}
        </Button>
        <Result state={removeState} />
      </form>
    );
  }
  if (schools.length === 0) return <p className="text-sm text-muted-foreground">No organizations to move them into.</p>;
  return (
    <form action={move} className="space-y-1">
      <input type="hidden" name="studentId" value={studentId} />
      <p className="text-sm text-muted-foreground">
        Individual. Moving them tells them their school&apos;s advisors can see grade summaries.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <select
          name="schoolId"
          aria-label="School to move them into"
          className={`${nativeSelectClass} h-8`}
          defaultValue=""
        >
          <option value="" disabled>
            Choose a school
          </option>
          {schools.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <Button type="submit" size="sm" disabled={moving}>
          {moving ? "Moving…" : "Move to school"}
        </Button>
      </div>
      <Result state={moveState} />
    </form>
  );
}
