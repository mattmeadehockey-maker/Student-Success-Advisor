"use client";

import { Loader2 } from "lucide-react";
import { useState, useTransition } from "react";
import { addFoundCoursesAction } from "@/features/data/canvas/actions";
import type { FoundCourse } from "@/features/data/canvas/links";
import { Button } from "@/shared/ui/button";

/**
 * "We found these courses": a checklist of what the course site offered, this term's classes ticked. One button turns
 * the ticked ones into courses and sets the rest aside.
 */
export function FoundCourses({
  found,
  onAdded,
  compact = false,
}: {
  found: FoundCourse[];
  onAdded?: (message: string) => void;
  /** Smaller, for a card on Home or Settings rather than a setup screen. */
  compact?: boolean;
}) {
  const [on, setOn] = useState<Set<string>>(
    () => new Set(found.filter((f) => f.suggested).map((f) => f.canvasCourseId)),
  );
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const n = on.size;

  const toggle = (id: string) =>
    setOn((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const add = () =>
    start(async () => {
      setError(null);
      const r = await addFoundCoursesAction([...on]);
      if (r.ok) onAdded?.(r.message);
      else setError(r.message);
    });

  return (
    <div className="space-y-4">
      <ul className="divide-y rounded-xl border bg-card">
        {found.map((f) => (
          <li key={f.canvasCourseId}>
            <label
              className={
                compact
                  ? "flex cursor-pointer items-center gap-3 px-3 py-2.5"
                  : "flex cursor-pointer items-center gap-3 px-4 py-3"
              }
            >
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-primary"
                checked={on.has(f.canvasCourseId)}
                onChange={() => toggle(f.canvasCourseId)}
                disabled={pending}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{f.code}</span>
                {f.name && <span className="block truncate text-xs text-muted-foreground">{f.name}</span>}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">{f.note}</span>
            </label>
          </li>
        ))}
      </ul>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button
        type="button"
        size={compact ? "default" : "lg"}
        className={compact ? "" : "w-full"}
        onClick={add}
        disabled={pending}
      >
        {pending ? (
          <>
            <Loader2 className="size-4 animate-spin" aria-hidden /> Adding and bringing in due dates
          </>
        ) : n === 0 ? (
          "None of these are my classes"
        ) : (
          `Add ${n} course${n === 1 ? "" : "s"}`
        )}
      </Button>
    </div>
  );
}
