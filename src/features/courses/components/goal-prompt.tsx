"use client";

import { useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { setCourseGoals } from "@/features/courses/actions";
import type { GoalPromptCourse } from "@/features/courses/data/goal-prompt";

/**
 * "Set your goals": one line per course whose goal was never chosen. Nothing is saved until the student picks a letter
 * and presses Save; courses left on "Choose…" keep counting as they do now, labelled as a default goal.
 */
export function GoalPrompt({ courses }: { courses: GoalPromptCourse[] }) {
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const chosen = Object.entries(picks).filter(([, g]) => g);

  return (
    <section aria-label="Set your goals" className="mx-auto mb-4 w-full max-w-3xl rounded-lg border bg-card p-4">
      <h2 className="text-sm font-medium">Set your goals</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Pick the letter you are aiming for in each course. Until you do, a course counts at a default goal and is marked
        that way in your GPA figures.
      </p>
      <ul className="mt-3 space-y-2">
        {courses.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <label htmlFor={`goal-${c.id}`} className="font-medium">
              {c.label}
            </label>
            <select
              id={`goal-${c.id}`}
              value={picks[c.id] ?? ""}
              onChange={(e) => setPicks((p) => ({ ...p, [c.id]: e.target.value }))}
              className="h-9 rounded-md border bg-background px-2 text-sm"
            >
              <option value="">{c.current ? `Choose… (now ${c.current}, default)` : "Choose…"}</option>
              {c.options.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex items-center gap-3">
        <Button
          type="button"
          size="sm"
          disabled={pending || chosen.length === 0}
          onClick={() =>
            startTransition(async () => {
              const r = await setCourseGoals(chosen.map(([courseId, goal]) => ({ courseId, goal })));
              setMessage(r.message);
              if (r.ok) setPicks({});
            })
          }
        >
          Save goals
        </Button>
        {message && (
          <span role="status" className="text-xs text-muted-foreground">
            {message}
          </span>
        )}
      </div>
    </section>
  );
}
