"use client";

import { Plus } from "lucide-react";
import { startTransition, useActionState, useId } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { nativeSelectClass } from "@/shared/ui/native-select";
import { addAssignment } from "@/features/courses/actions";

/** Adds an assignment by hand: for work that isn't in Canvas or the syllabus, such as a past course's. */
export function AddAssignmentForm({
  courseId,
  categories,
}: {
  courseId: string;
  categories: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(addAssignment, null);
  const id = useId();
  return (
    <details className="mt-3 rounded-md border border-dashed">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 text-sm font-medium text-primary">
        <Plus className="size-4" aria-hidden /> Add an assignment
      </summary>
      <form
        className="grid gap-2 border-t p-3"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          startTransition(() => action(fd));
        }}
      >
        <input type="hidden" name="courseId" value={courseId} />
        <div className="grid gap-2 sm:grid-cols-[2fr_1fr]">
          <div className="space-y-1">
            <Label htmlFor={`${id}-title`} className="text-xs">
              Title
            </Label>
            <Input id={`${id}-title`} name="title" required maxLength={160} autoComplete="off" className="h-8" />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-cat`} className="text-xs">
              Category
            </Label>
            <select id={`${id}-cat`} name="categoryId" className={`${nativeSelectClass} w-full`} defaultValue="">
              <option value="">None</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor={`${id}-points`} className="text-xs">
              Points possible
            </Label>
            <Input id={`${id}-points`} name="points" required inputMode="decimal" autoComplete="off" className="h-8" />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-score`} className="text-xs">
              Your score (blank if not graded)
            </Label>
            <Input id={`${id}-score`} name="score" inputMode="decimal" autoComplete="off" className="h-8" />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-date`} className="text-xs">
              Due or graded on (optional)
            </Label>
            <Input id={`${id}-date`} name="date" type="date" className="h-8" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "Adding…" : "Add assignment"}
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
