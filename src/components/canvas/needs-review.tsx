"use client";

import { AlertTriangle } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";
import { CourseChip } from "@/components/course-chip";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { resolveReview } from "@/lib/canvas/actions";
import type { ReviewChoice } from "@/lib/canvas/review";

export interface ReviewItemView {
  id: string;
  kind: string;
  message: string;
  course: { id: string; code: string; color: string } | null;
  choices: ReviewChoice[];
}

const LABELS: Record<ReviewChoice, string> = {
  canvas: "Use Canvas",
  mine: "Keep mine",
  delete: "Delete it",
  keep: "Keep it",
};

const HINTS: Record<string, string> = {
  removed: "“Keep it” unlinks it from Canvas so it stays as your own item.",
};

/** Canvas disagreements waiting for the student's call. */
export function NeedsReviewPanel({ items }: { items: ReviewItemView[] }) {
  const [visible, hide] = useOptimistic(items, (state, id: string) => state.filter((i) => i.id !== id));
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (visible.length === 0) return null;

  const choose = (id: string, choice: ReviewChoice) =>
    startTransition(async () => {
      hide(id);
      const r = await resolveReview(id, choice);
      setError(r.ok ? null : r.message);
    });

  return (
    <section
      aria-labelledby="review-heading"
      className="mb-3 flex max-h-48 shrink-0 flex-col rounded-sm border border-amber-300 bg-amber-50/60 p-3 dark:border-amber-900 dark:bg-amber-950/20"
    >
      <h2 id="review-heading" className="mb-1 flex items-center gap-2 text-sm font-semibold">
        <AlertTriangle className="size-4 text-amber-600" aria-hidden />
        Needs review · {visible.length}
      </h2>
      <p className="mb-3 text-xs text-muted-foreground">
        Canvas and your records disagree. Pick which one is right; your choice sticks until Canvas changes it again.
      </p>
      <ScrollArea label="Items needing review" rows="li" className="min-h-16">
        <ul className="divide-y divide-amber-200 dark:divide-amber-900">
          {visible.map((item) => (
            <li key={item.id} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-0.5">
                {item.course && <CourseChip course={item.course} />}
                <p className="text-sm">{item.message}</p>
                {HINTS[item.kind] && <p className="text-xs text-muted-foreground">{HINTS[item.kind]}</p>}
              </div>
              <div className="flex shrink-0 gap-2">
                {item.choices.map((c, i) => (
                  <Button
                    key={c}
                    size="sm"
                    variant={i === 0 ? "default" : "outline"}
                    onClick={() => choose(item.id, c)}
                  >
                    {LABELS[c]}
                  </Button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </ScrollArea>
      {error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
