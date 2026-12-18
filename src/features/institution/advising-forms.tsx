"use client";

import { useActionState } from "react";
import {
  addAdvisorNote,
  addAdvisorTask,
  setStudentAdvisor,
  withdrawAdvisorTask,
  type AdvisingResult,
} from "@/shared/institution/advising-actions";
import { Button } from "@/shared/ui/button";
import { nativeSelectClass } from "@/shared/ui/native-select";

export function NoteForm({ studentId }: { studentId: string }) {
  const [state, run, pending] = useActionState<AdvisingResult, FormData>(addAdvisorNote, null);
  return (
    <form action={run} className="space-y-2">
      <input type="hidden" name="studentId" value={studentId} />
      <textarea
        name="body"
        required
        maxLength={5000}
        rows={3}
        className="w-full rounded-md border bg-background p-2 text-sm"
        aria-label="New note"
      />
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          Add note
        </Button>
        {state && <span className={state.ok ? "text-xs" : "text-xs text-destructive"}>{state.message}</span>}
      </div>
    </form>
  );
}

export function AssignForm({
  studentId,
  advisorId,
  advisors,
}: {
  studentId: string;
  advisorId: string;
  advisors: { id: string; label: string }[];
}) {
  const [state, run, pending] = useActionState<AdvisingResult, FormData>(setStudentAdvisor, null);
  return (
    <form action={run} className="flex items-center gap-2">
      <input type="hidden" name="studentId" value={studentId} />
      <select name="advisorId" defaultValue={advisorId} className={nativeSelectClass} aria-label="Advisor">
        <option value="">Not assigned</option>
        {advisors.map((a) => (
          <option key={a.id} value={a.id}>
            {a.label}
          </option>
        ))}
      </select>
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        Save
      </Button>
      {state && !state.ok && <span className="text-xs text-destructive">{state.message}</span>}
    </form>
  );
}

export function TaskForm({ studentId }: { studentId: string }) {
  const [state, run, pending] = useActionState<AdvisingResult, FormData>(addAdvisorTask, null);
  return (
    <form action={run} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="studentId" value={studentId} />
      <input
        name="title"
        required
        maxLength={200}
        placeholder="For example: Book a meeting with the registrar"
        aria-label="New task"
        className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
      />
      <input
        type="date"
        name="dueOn"
        aria-label="Due date (optional)"
        className="rounded-md border bg-background px-2 py-1.5 text-sm"
      />
      <Button type="submit" size="sm" disabled={pending}>
        Give task
      </Button>
      {state && <span className={state.ok ? "text-xs" : "text-xs text-destructive"}>{state.message}</span>}
    </form>
  );
}

export function WithdrawTaskButton({ studentId, taskId }: { studentId: string; taskId: string }) {
  const [, run, pending] = useActionState<AdvisingResult, FormData>(withdrawAdvisorTask, null);
  return (
    <form action={run}>
      <input type="hidden" name="studentId" value={studentId} />
      <input type="hidden" name="taskId" value={taskId} />
      <Button type="submit" size="xs" variant="outline" disabled={pending}>
        Withdraw
      </Button>
    </form>
  );
}
