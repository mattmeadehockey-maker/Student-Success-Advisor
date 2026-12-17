"use client";

import { useActionState, useState } from "react";
import {
  addGroupMemberAction,
  createGroupAction,
  deleteGroupAction,
  removeGroupMemberAction,
  retractAnnouncementAction,
  sendAnnouncementAction,
  setLiaisonAction,
  type CommResult,
} from "@/shared/institution/communication-actions";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { nativeSelectClass } from "@/shared/ui/native-select";

type Option = { id: string; label: string };
const Msg = ({ s }: { s: CommResult }) =>
  s ? (
    <span role={s.ok ? "status" : "alert"} className={s.ok ? "text-xs" : "text-xs text-destructive"}>
      {s.message}
    </span>
  ) : null;

export interface AudienceChoice {
  value: string;
  label: string;
}

/** The composer. `audiences` is what this sender may use; counts are shown in the labels. */
export function Composer({
  audiences,
  groups,
  students,
}: {
  audiences: AudienceChoice[];
  groups: Option[];
  students: Option[];
}) {
  const [state, run, pending] = useActionState<CommResult, FormData>(sendAnnouncementAction, null);
  const [audience, setAudience] = useState(audiences[0]?.value ?? "my_students");
  const [len, setLen] = useState(0);
  return (
    <form action={run} className="space-y-2">
      <label className="grid gap-1 text-xs text-muted-foreground">
        To
        <select
          name="audience"
          value={audience}
          onChange={(e) => setAudience(e.target.value)}
          className={nativeSelectClass}
        >
          {audiences.map((a) => (
            <option key={a.value} value={a.value}>
              {a.label}
            </option>
          ))}
        </select>
      </label>
      {audience.includes("group") && (
        <select name="groupId" className={nativeSelectClass} aria-label="Group" required>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.label}
            </option>
          ))}
        </select>
      )}
      {audience === "one_student" && (
        <select name="studentId" className={nativeSelectClass} aria-label="Student" required>
          {students.map((g) => (
            <option key={g.id} value={g.id}>
              {g.label}
            </option>
          ))}
        </select>
      )}
      <Input name="title" placeholder="Title (optional)" maxLength={100} className="h-8" />
      <textarea
        name="body"
        required
        maxLength={1000}
        rows={4}
        onChange={(e) => setLen(e.target.value.length)}
        className="w-full rounded-md border bg-background p-2 text-sm"
        aria-label="Message"
      />
      <p className="text-xs text-muted-foreground">
        {len}/1000. Students see it in the app; those who turned on email also get a copy. You won&apos;t see who read
        it.
      </p>
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          Send
        </Button>
        <Msg s={state} />
      </div>
    </form>
  );
}

export function RetractButton({ id }: { id: string }) {
  const [state, run, pending] = useActionState<CommResult, FormData>(retractAnnouncementAction, null);
  return (
    <form action={run} className="inline-flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" size="xs" variant="outline" disabled={pending}>
        Retract
      </Button>
      <Msg s={state} />
    </form>
  );
}

export function NewGroupForm({ advisors }: { advisors: Option[] }) {
  const [state, run, pending] = useActionState<CommResult, FormData>(createGroupAction, null);
  return (
    <form action={run} className="flex flex-wrap items-end gap-2">
      <label className="grid gap-1 text-xs text-muted-foreground">
        New group
        <Input name="name" required maxLength={60} className="h-8 w-56" placeholder="e.g. Student-athlete" />
      </label>
      <select name="liaison" className={nativeSelectClass} aria-label="Liaison">
        <option value="">No liaison</option>
        {advisors.map((a) => (
          <option key={a.id} value={a.id}>
            {a.label}
          </option>
        ))}
      </select>
      <Button type="submit" size="sm" disabled={pending}>
        Make group
      </Button>
      <Msg s={state} />
    </form>
  );
}

export function GroupControls({
  groupId,
  liaison,
  advisors,
  students,
}: {
  groupId: string;
  liaison: string;
  advisors: Option[];
  students: Option[];
}) {
  const [a, runA] = useActionState<CommResult, FormData>(setLiaisonAction, null);
  const [b, runB] = useActionState<CommResult, FormData>(addGroupMemberAction, null);
  const [c, runC] = useActionState<CommResult, FormData>(deleteGroupAction, null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <form action={runA} className="flex items-center gap-1">
        <input type="hidden" name="groupId" value={groupId} />
        <select name="liaison" defaultValue={liaison} className={nativeSelectClass} aria-label="Liaison">
          <option value="">No liaison</option>
          {advisors.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
        <Button type="submit" size="xs" variant="outline">
          Save
        </Button>
        <Msg s={a} />
      </form>
      <form action={runB} className="flex items-center gap-1">
        <input type="hidden" name="groupId" value={groupId} />
        <select name="studentId" className={nativeSelectClass} aria-label="Add a student">
          {students.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
        <Button type="submit" size="xs" variant="outline">
          Add student
        </Button>
        <Msg s={b} />
      </form>
      <form action={runC}>
        <input type="hidden" name="groupId" value={groupId} />
        <Button type="submit" size="xs" variant="outline">
          Delete group
        </Button>
        <Msg s={c} />
      </form>
    </div>
  );
}

export function RemoveMemberButton({ groupId, studentId }: { groupId: string; studentId: string }) {
  const [, run] = useActionState<CommResult, FormData>(removeGroupMemberAction, null);
  return (
    <form action={run} className="inline">
      <input type="hidden" name="groupId" value={groupId} />
      <input type="hidden" name="studentId" value={studentId} />
      <button type="submit" className="text-xs underline underline-offset-4" aria-label="Remove from group">
        remove
      </button>
    </form>
  );
}
