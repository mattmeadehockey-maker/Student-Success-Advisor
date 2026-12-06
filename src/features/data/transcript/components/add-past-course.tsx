"use client";

import { Plus } from "lucide-react";
import { startTransition, useActionState, useId, useRef } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { addPastCourseAction } from "@/features/data/transcript/past-actions";

/**
 * "Add a past course": for a course the transcript is missing, or a student with no transcript. Pick an earlier
 * semester from the list or type a new one (a season and a year, like Spring 2025).
 */
export function AddPastCourse({ semesters }: { semesters: string[] }) {
  const [state, action, pending] = useActionState(addPastCourseAction, null);
  const formRef = useRef<HTMLFormElement>(null);
  const listId = useId();
  const field = (name: string, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="space-y-1">
      <Label htmlFor={`${listId}-${name}`} className="text-xs">
        {label}
      </Label>
      <Input id={`${listId}-${name}`} name={name} autoComplete="off" className="h-8" {...props} />
    </div>
  );
  return (
    <details className="group rounded-md border border-dashed">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 text-sm font-medium text-primary">
        <Plus className="size-4" aria-hidden /> Add a past course
      </summary>
      <form
        ref={formRef}
        className="grid gap-2 border-t p-3"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const fd = new FormData(form);
          startTransition(async () => {
            action(fd);
          });
        }}
      >
        <p className="text-xs text-muted-foreground">
          For a course your transcript doesn&apos;t list. It counts toward your GPA like any other past course.
        </p>
        <div className="grid gap-2 sm:grid-cols-3">
          {field("term", "Semester", { list: `${listId}-terms`, placeholder: "Spring 2025", required: true })}
          {field("code", "Code", { placeholder: "ACC 1000", required: true })}
          {field("title", "Title", { placeholder: "Introduction to Financial Accounting", required: true })}
        </div>
        <datalist id={`${listId}-terms`}>
          {semesters.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
        <div className="grid gap-2 sm:grid-cols-3">
          {field("grade", "Final grade", { placeholder: "A-, P, W (blank if none)" })}
          {field("credits", "Credits", { placeholder: "4", inputMode: "decimal", required: true })}
          {field("notes", "Note (optional)", { maxLength: 600 })}
        </div>
        <div className="flex items-center gap-2">
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "Adding…" : "Add course"}
          </Button>
          {state && (
            <span role={state.ok ? "status" : "alert"} className={state.ok ? "text-xs" : "text-xs text-destructive"}>
              {state.message}
            </span>
          )}
        </div>
      </form>
    </details>
  );
}
