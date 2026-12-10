"use client";

import { Sprout, X } from "lucide-react";
import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { removeHabit } from "../actions";

export interface MyHabit {
  id: string;
  title: string;
  why: string;
  /** When it was saved, already written out ("Dec 10"). */
  savedOn: string;
}

/** Journal → Habits: the habits saved from the Advisor's habit card, apart from the journal entries. */
export function MyHabits({ habits }: { habits: MyHabit[] }) {
  const [shown, drop] = useOptimistic(habits, (list, id: string) => list.filter((h) => h.id !== id));
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();

  return (
    <section aria-label="Saved habits" className="space-y-3">
      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Habits you save from the{" "}
          <Link href="/" className="text-primary underline underline-offset-4">
            Advisor
          </Link>{" "}
          page appear here.
        </p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {shown.map((h) => (
            <li key={h.id} className="flex items-start gap-3 rounded-2xl border bg-card p-3.5">
              <Sprout className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden strokeWidth={1.75} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{h.title}</p>
                {h.why && <p className="mt-0.5 text-sm text-muted-foreground">{h.why}</p>}
                <p className="mt-1 text-xs text-muted-foreground">Saved {h.savedOn}</p>
              </div>
              <button
                type="button"
                aria-label={`Remove ${h.title}`}
                title="Remove"
                onClick={() =>
                  start(async () => {
                    drop(h.id);
                    const result = await removeHabit(h.id);
                    setError(result.ok ? null : result.message);
                  })
                }
                className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
