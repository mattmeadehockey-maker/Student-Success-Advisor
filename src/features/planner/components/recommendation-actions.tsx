"use client";

import { Check, ListPlus, ThumbsDown, Undo2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/dialog";
import { nativeSelectClass } from "@/shared/ui/native-select";
import { addRecommendationTask, markRecommendation, undoRecommendation } from "@/features/planner/plan-advice/actions";
import type { CardState } from "@/features/planner/plan-advice/labels";
import { TASK_MINUTES_MAX, TASK_MINUTES_MIN, TASK_TITLE_MAX } from "@/features/planner/plan-advice/task-limits";
import type { TaskProposal } from "@/features/planner/plan-advice/types";
import { cn } from "@/shared/lib/utils";

const FIELD =
  "w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

/** The preview the student edits and confirms. Nothing is created until Confirm. */
function AddToTasksDialog({
  recommendationKey,
  proposal,
  courses,
  today,
  open,
  onOpenChange,
}: {
  recommendationKey: string;
  proposal: TaskProposal;
  courses: { id: string; code: string }[];
  today: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [title, setTitle] = useState(proposal.title);
  const [courseId, setCourseId] = useState(proposal.courseId);
  const [date, setDate] = useState(proposal.date);
  const [minutes, setMinutes] = useState(String(proposal.minutes));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function confirm(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await addRecommendationTask(recommendationKey, {
        title,
        courseId,
        date,
        minutes: Number(minutes),
      });
      if (result.ok) onOpenChange(false);
      else setError(result.message);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={confirm} className="space-y-4">
          <div>
            <DialogTitle>Add to my tasks</DialogTitle>
            <DialogDescription>
              This is the task that will be created. Change anything you like, then confirm.
            </DialogDescription>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="task-title" className="label-caps">
              Task
            </label>
            <input
              id="task-title"
              className={FIELD}
              value={title}
              maxLength={TASK_TITLE_MAX}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="task-course" className="label-caps">
              Course
            </label>
            <select
              id="task-course"
              className={cn(nativeSelectClass, "w-full")}
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-3">
            <div className="space-y-1.5">
              <label htmlFor="task-date" className="label-caps">
                Day
              </label>
              <input
                id="task-date"
                type="date"
                className={cn(FIELD, "w-auto")}
                value={date}
                min={today}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="task-minutes" className="label-caps">
                Minutes
              </label>
              <input
                id="task-minutes"
                type="number"
                className={cn(FIELD, "w-24")}
                value={minutes}
                min={TASK_MINUTES_MIN}
                max={TASK_MINUTES_MAX}
                step={5}
                onChange={(e) => setMinutes(e.target.value)}
                required
              />
            </div>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Adding…" : "Confirm"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Done / Not useful / Add to my tasks, or the card's current state with a way to undo it. */
export function RecommendationActions({
  recommendationKey,
  state,
  task,
  courses,
  today,
}: {
  recommendationKey: string;
  state: CardState;
  task: TaskProposal | null;
  courses: { id: string; code: string }[];
  today: string;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<{ ok: boolean; message: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.message);
    });
  }

  if (state !== "open") {
    const text =
      state === "in-tasks" ? "In your tasks" : state === "done" ? "Done" : "Marked not useful. Hidden for a few weeks.";
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="inline-flex items-center gap-1.5 font-medium">
          {state !== "not-useful" && <Check className="size-4 text-emerald-600 dark:text-emerald-400" aria-hidden />}
          {text}
        </span>
        <Button
          variant="ghost"
          size="xs"
          disabled={pending}
          onClick={() => run(() => undoRecommendation(recommendationKey))}
        >
          <Undo2 aria-hidden /> Undo
        </Button>
        {error && (
          <span role="alert" className="text-xs text-destructive">
            {error}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button
        size="xs"
        variant="outline"
        disabled={pending}
        onClick={() => run(() => markRecommendation(recommendationKey, "done"))}
      >
        <Check aria-hidden /> Done
      </Button>
      {task && courses.length > 0 && (
        <>
          <Button size="xs" variant="outline" disabled={pending} onClick={() => setOpen(true)}>
            <ListPlus aria-hidden /> Add task
          </Button>
          {open && (
            <AddToTasksDialog
              recommendationKey={recommendationKey}
              proposal={task}
              courses={courses}
              today={today}
              open={open}
              onOpenChange={setOpen}
            />
          )}
        </>
      )}
      <Button
        size="xs"
        variant="ghost"
        disabled={pending}
        title="Not useful: hide this for a few weeks"
        aria-label="Not useful"
        onClick={() => run(() => markRecommendation(recommendationKey, "not-useful"))}
      >
        <ThumbsDown aria-hidden />
      </Button>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </div>
  );
}
