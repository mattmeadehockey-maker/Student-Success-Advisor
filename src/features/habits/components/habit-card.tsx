"use client";

import { Check } from "lucide-react";
import { useState, useTransition } from "react";
import { saveHabit } from "../actions";
import type { Habit } from "../lib/habit-bank";

/**
 * The Advisor's daily habit: a soft bronze card with where it comes from (the student's own data or the study-habit
 * bank), a title, why it helps, and Save to Journal (it then shows under Journal → My habits).
 */
export function HabitCard({ habit, semesterId }: { habit: Habit; semesterId?: string }) {
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const personal = habit.id.startsWith("personal-");

  return (
    <section
      aria-labelledby="daily-habit"
      className="flex w-full flex-col gap-4 rounded-[var(--radius-panel)] border border-primary/20 bg-gradient-to-b from-accent/70 to-card p-5 sm:flex-row sm:items-start"
    >
      <div className="min-w-0 flex-1">
        <p className="label-caps text-primary">Today&apos;s habit · {personal ? "from your data" : "study habit"}</p>
        <h3 id="daily-habit" className="mt-1.5 text-base font-semibold tracking-tight">
          {habit.title}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">{habit.why}</p>
        {!personal && <p className="mt-1.5 text-xs text-muted-foreground/80">{habit.source}</p>}
        {error && (
          <p role="alert" className="mt-1.5 text-xs text-destructive">
            {error}
          </p>
        )}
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
        className="inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-full border bg-card px-3.5 py-1.5 text-xs font-medium transition-colors hover:bg-accent/60 disabled:cursor-default disabled:opacity-80"
      >
        {saved ? (
          <>
            Saved to Journal <Check className="size-3.5 text-primary" aria-hidden />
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
