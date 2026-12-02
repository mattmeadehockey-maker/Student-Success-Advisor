"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { CourseDot } from "@/components/course-chip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateCourseSettings, updatePlanSettings, type ActionResult } from "@/lib/actions";
import { cn } from "@/lib/utils";

const selectClass =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

function Result({ state }: { state: ActionResult | null }) {
  if (!state) return null;
  return (
    <span role="status" className={cn("text-xs", state.ok ? "text-emerald-700 dark:text-emerald-400" : "text-destructive")}>
      {state.message}
    </span>
  );
}

/**
 * Submit without React's automatic form reset, which would snap the inputs
 * back to their old defaults before the refreshed values arrive.
 */
function submitWithoutReset(action: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
}

export interface CourseSettingsRow {
  id: string;
  code: string;
  name: string;
  color: string;
  targetGrade: string;
  termStartDate: string;
  letters: { letter: string; minPercent: number }[];
}

export function CourseSettingsForm({ course }: { course: CourseSettingsRow }) {
  const [state, action, pending] = useActionState(updateCourseSettings, null);
  return (
    <form action={action} onSubmit={submitWithoutReset(action)} className="grid items-end gap-3 py-4 sm:grid-cols-[1fr_10rem_11rem_auto]">
      <input type="hidden" name="courseId" value={course.id} />
      <div className="min-w-0">
        <div className="flex items-center gap-2 font-medium">
          <CourseDot color={course.color} />
          {course.code}
        </div>
        <div className="truncate text-sm text-muted-foreground">{course.name}</div>
      </div>
      <div className="space-y-1">
        <Label htmlFor={`target-${course.id}`}>Target grade</Label>
        <select id={`target-${course.id}`} name="targetGrade" defaultValue={course.targetGrade} className={selectClass}>
          {course.letters.map((l) => (
            <option key={l.letter} value={l.letter}>
              {l.letter} ({l.minPercent}%+)
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <Label htmlFor={`term-${course.id}`}>Term start date</Label>
        <Input id={`term-${course.id}`} name="termStartDate" type="date" defaultValue={course.termStartDate} required />
      </div>
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
        <Result state={state} />
      </div>
    </form>
  );
}

export function PlanSettingsForm({ dailyHoursCap }: { dailyHoursCap: number }) {
  const [state, action, pending] = useActionState(updatePlanSettings, null);
  return (
    <form action={action} onSubmit={submitWithoutReset(action)} className="flex flex-wrap items-end gap-3">
      <div className="space-y-1">
        <Label htmlFor="dailyHoursCap">Daily study cap (hours)</Label>
        <Input id="dailyHoursCap" name="dailyHoursCap" type="number" min={0.5} max={16} step={0.5} defaultValue={dailyHoursCap} className="w-28" />
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </Button>
      <Result state={state} />
    </form>
  );
}
