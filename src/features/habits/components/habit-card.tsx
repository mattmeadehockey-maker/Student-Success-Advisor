"use client";

import { Check, Sprout } from "lucide-react";
import { useState, useTransition } from "react";
import { saveHabit } from "../actions";
import type { Habit } from "../lib/habit-bank";

/** The Advisor's daily habit: a title, why it helps, and Save to Journal (it then shows under Journal → My habits). */
export function HabitCard({ habit, semesterId }: { habit: Habit; semesterId?: string }) {
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  return (
    <section
      aria-labelledby="daily-habit"
      className="flex w-full flex-col gap-3 rounded-2xl border bg-card p-4 sm:flex-row sm:items-center"
    >
      <div className="flex min-w-0 flex-1 gap-3">
        <Sprout className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden strokeWidth={1.75} />
        <div className="min-w-0">
          <p className="label-caps text-muted-foreground">Today&apos;s habit</p>
          <h3 id="daily-habit" className="mt-1 text-sm font-medium">
            {habit.title}
          </h3>
          <p className="mt-0.5 text-sm text-muted-foreground">{habit.why}</p>
          <p className="mt-1 text-xs text-muted-foreground/80">{habit.source}</p>
          {error && (
            <p role="alert" className="mt-1 text-xs text-destructive">
              {error}
            </p>
          )}
        </div>
      </div>
      <button
        type="button"
        disabled={saved || saving}
        onClick={() =>
          startSaving(async () => {
            const result = await saveHabit(habit.id, semesterId);
            if (result.ok) {
              setSaved(true);
              setError(null);
            } else setError(result.message);
          })
        }
        className="inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors hover:bg-accent/50 disabled:opacity-70 sm:self-center"
      >
        {saved ? (
          <>
            Saved <Check className="size-3.5" aria-hidden />
          </>
        ) : saving ? (
          "Saving…"
        ) : (
          "Save to Journal"
        )}
      </button>
    </section>
  );
}
