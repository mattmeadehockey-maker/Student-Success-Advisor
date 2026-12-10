"use client";

import { Check } from "lucide-react";
import { useState, useTransition } from "react";
import { InfoTip } from "@/shared/components/info-button";
import { saveHabit } from "../actions";
import type { Habit } from "../lib/habit-bank";

/**
 * The Advisor's daily habit: a thin strip with the title and Save to Journal; where it comes from and why it helps
 * show in the little "i" (it then shows under Journal → My habits).
 */
export function HabitCard({ habit, semesterId }: { habit: Habit; semesterId?: string }) {
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const personal = habit.id.startsWith("personal-");

  return (
    <section
      aria-labelledby="daily-habit"
      className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-full border border-primary/20 bg-accent/40 py-1.5 pr-1.5 pl-4"
    >
      <p className="label-caps hidden shrink-0 text-primary sm:block">Today&apos;s habit</p>
      <h3 id="daily-habit" className="min-w-0 flex-1 truncate text-sm font-medium tracking-tight" title={habit.title}>
        {habit.title}
      </h3>
      <InfoTip label="Why this habit" side="bottom">
        <span className="block font-medium">{personal ? "From your data" : "Study habit"}</span>
        <span className="block">{habit.why}</span>
        {!personal && <span className="block opacity-70">{habit.source}</span>}
      </InfoTip>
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
        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs font-medium transition-colors hover:bg-accent/60 disabled:cursor-default disabled:opacity-80"
      >
        {saved ? (
          <>
            Saved <Check className="size-3.5 text-primary" aria-hidden />
          </>
        ) : saving ? (
          "Saving…"
        ) : (
          "Save to Journal"
        )}
      </button>
      {error && (
        <p role="alert" className="basis-full pl-1 text-xs text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
