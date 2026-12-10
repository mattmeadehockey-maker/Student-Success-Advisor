"use client";

import { Check, Sprout } from "lucide-react";
import { useState, useTransition } from "react";
import { saveHabit } from "../actions";
import type { Habit } from "../lib/habit-bank";

/** Journal → Habits: a few habits picked for the student, each with why it was picked and a Save button. */
export function SuggestedHabits({ habits, semesterId }: { habits: Habit[]; semesterId?: string }) {
  if (habits.length === 0) return null;
  return (
    <section aria-labelledby="suggested-habits" className="space-y-3">
      <h2 id="suggested-habits" className="label-caps">
        Suggested for you
      </h2>
      <ul className="grid gap-2 sm:grid-cols-3">
        {habits.map((h) => (
          <Suggestion key={h.id} habit={h} semesterId={semesterId} />
        ))}
      </ul>
    </section>
  );
}

function Suggestion({ habit, semesterId }: { habit: Habit; semesterId?: string }) {
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const personal = habit.id.startsWith("personal-");
  return (
    <li className="flex flex-col gap-2 rounded-2xl border border-primary/20 bg-gradient-to-b from-accent/60 to-card p-3.5">
      <p className="label-caps flex items-center gap-1.5 text-primary">
        <Sprout className="size-3.5" aria-hidden strokeWidth={1.75} />
        {personal ? "From your data" : "Study habit"}
      </p>
      <p className="text-sm font-medium">{habit.title}</p>
      <p className="text-sm text-muted-foreground">{habit.why}</p>
      {!personal && <p className="text-xs text-muted-foreground/80">{habit.source}</p>}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={saved || saving}
        onClick={() =>
          start(async () => {
            const result = await saveHabit(habit.id, semesterId);
            if (result.ok) {
              setSaved(true);
              setError(null);
            } else setError(result.message);
          })
        }
        className="mt-auto inline-flex items-center justify-center gap-1.5 self-start rounded-full border bg-card px-3.5 py-1.5 text-xs font-medium transition-colors hover:bg-accent/60 disabled:cursor-default disabled:opacity-80"
      >
        {saved ? (
          <>
            Saved <Check className="size-3.5 text-primary" aria-hidden />
          </>
        ) : saving ? (
          "Saving…"
        ) : (
          "Save habit"
        )}
      </button>
    </li>
  );
}
