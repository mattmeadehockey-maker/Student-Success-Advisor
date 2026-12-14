"use client";

import { CheckCircle2 } from "lucide-react";
import { startTransition, useActionState, useId, useState, useTransition } from "react";
import { markCourseCompleted, reopenCourse } from "@/features/courses/actions";
import { compareFinal } from "@/features/courses/lib/final-compare";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { nativeSelectClass } from "@/shared/ui/native-select";
import { cn } from "@/shared/lib/utils";

export interface CompletionState {
  /** The mark the student reported, or null when they have not marked the course finished. */
  reported: { grade: string; percent: number | null } | null;
  /** The final grade from an imported transcript, which wins over a reported one. */
  transcriptGrade: string | null;
}

/**
 * "Is this course finished and graded?" on the Assignments tab. The student reports the teacher's final mark; it is
 * compared with the grade their entered scores work out to, and the reported mark is the one the course card shows.
 */
export function CourseCompletion({
  courseId,
  letters,
  completion,
  calculatedPercent,
  calculatedLetter,
  ungradedCount,
}: {
  courseId: string;
  /** The letters on the course's scale, highest first. */
  letters: string[];
  completion: CompletionState;
  calculatedPercent: number | null;
  calculatedLetter: string | null;
  /** Assignments with no score yet (not counting excused or missing). */
  ungradedCount: number;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(markCourseCompleted, null);
  const [reopening, startReopen] = useTransition();
  const { reported, transcriptGrade } = completion;
  const allGraded = ungradedCount === 0;

  if (transcriptGrade) {
    return (
      <div className="mb-3 flex shrink-0 items-start gap-2 rounded-lg border border-emerald-600/30 bg-emerald-600/5 px-3 py-2 text-sm">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
        <p>
          <span className="font-medium">Completed and graded.</span> Your transcript shows a final grade of{" "}
          <span className="font-semibold">{transcriptGrade}</span>
          {reported && reported.grade !== transcriptGrade ? `; you had reported ${reported.grade}` : ""}.
        </p>
      </div>
    );
  }

  const showForm = open || !reported;
  const compare = reported
    ? compareFinal({
        reportedLetter: reported.grade,
        reportedPercent: reported.percent,
        calculatedPercent,
        calculatedLetter,
      })
    : null;

  return (
    <div
      className={cn(
        "mb-3 shrink-0 rounded-lg border px-3 py-2 text-sm",
        reported ? "border-emerald-600/30 bg-emerald-600/5" : "border-dashed",
      )}
    >
      {reported && compare && (
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
            <div>
              <p>
                <span className="font-medium">Completed and graded.</span> Final mark:{" "}
                <span className="font-semibold">
                  {reported.grade}
                  {reported.percent !== null ? ` (${Math.round(reported.percent * 10) / 10}%)` : ""}
                </span>
              </p>
              <p className="text-xs text-muted-foreground">
                {compare.message}
                {ungradedCount > 0
                  ? ` ${ungradedCount} assignment${ungradedCount === 1 ? " has" : "s have"} no score.`
                  : ""}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 gap-1.5">
            <Button type="button" variant="outline" size="sm" onClick={() => setOpen((o) => !o)}>
              {open ? "Cancel" : "Edit"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={reopening}
              onClick={() => startReopen(() => void reopenCourse(courseId))}
            >
              {reopening ? "Reopening…" : "Reopen"}
            </Button>
          </div>
        </div>
      )}

      {!reported && (
        <p className={showForm ? "mb-2" : ""}>
          <span className="font-medium">
            {allGraded
              ? "All assignments are graded. Did your teacher post a final grade?"
              : "Course finished and graded?"}
          </span>{" "}
          <span className="text-xs text-muted-foreground">
            {allGraded
              ? "Enter it to mark the course completed."
              : "If your teacher gave a final grade without scoring everything, enter it here: it becomes the grade this course shows."}
          </span>
        </p>
      )}

      {showForm && (
        <form
          className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            startTransition(() => {
              action(fd);
              setOpen(false);
            });
          }}
        >
          <input type="hidden" name="courseId" value={courseId} />
          <div className="space-y-1">
            <Label htmlFor={`${id}-grade`} className="text-xs">
              Final grade your teacher gave
            </Label>
            <select
              id={`${id}-grade`}
              name="finalGrade"
              required
              className={`${nativeSelectClass} w-full`}
              defaultValue={reported?.grade ?? ""}
            >
              <option value="" disabled>
                Choose…
              </option>
              {letters.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
              <option value="Pass">Pass</option>
              <option value="Fail">Fail</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-pct`} className="text-xs">
              Final percent (optional)
            </Label>
            <Input
              id={`${id}-pct`}
              name="finalPercent"
              inputMode="decimal"
              autoComplete="off"
              placeholder="e.g. 91.5"
              defaultValue={reported?.percent ?? ""}
              className="h-8"
            />
          </div>
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "Saving…" : reported ? "Save" : "Mark as completed"}
          </Button>
        </form>
      )}
      {state && !state.ok && (
        <p role="alert" className="mt-1.5 text-xs text-destructive">
          {state.message}
        </p>
      )}
    </div>
  );
}
