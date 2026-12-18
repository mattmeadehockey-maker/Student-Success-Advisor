"use client";

import { useTransition } from "react";
import { toggleTask } from "@/shared/institution/student-actions";

export interface StudentTask {
  id: string;
  title: string;
  dueOn: string | null;
  from: string;
  done: boolean;
  overdue: boolean;
}

/** Tasks from the student's advisor: a tick box each. The student decides when it is done. */
export function StudentTasks({ tasks }: { tasks: StudentTask[] }) {
  const [pending, start] = useTransition();
  return (
    <ul className="space-y-1.5" aria-busy={pending}>
      {tasks.map((t) => (
        <li key={t.id} className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            id={`task-${t.id}`}
            checked={t.done}
            disabled={pending}
            onChange={(e) => start(() => toggleTask(t.id, e.target.checked))}
            className="mt-1 size-4 shrink-0 accent-[var(--primary)]"
          />
          <label htmlFor={`task-${t.id}`} className="min-w-0 flex-1">
            <span className={t.done ? "text-muted-foreground line-through" : undefined}>{t.title}</span>
            <span className="block text-xs text-muted-foreground">
              From {t.from}
              {t.dueOn ? ` · due ${t.dueOn}` : ""}
              {t.overdue ? " · overdue" : ""}
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}
