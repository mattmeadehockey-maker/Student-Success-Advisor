"use client";

import { Plus } from "lucide-react";
import { JOURNAL_OPEN_EVENT, type JournalOpenDetail } from "@/features/journal/components/journal-launcher";
import { Button } from "@/shared/ui/button";

/**
 * "Anything unusual coming up?": opens the journal panel (the round button on every page) with the event starting
 * today, so a trip or a busy stretch is logged in one place and Plan can use it.
 */
export function CheckIn({ today }: { today: string }) {
  return (
    <section
      id="check-in"
      aria-labelledby="check-in-title"
      className="flex scroll-mt-16 flex-wrap items-center justify-between gap-3 rounded-md border bg-card p-4"
    >
      <div>
        <h3 id="check-in-title" className="text-sm font-bold">
          Anything unusual coming up?
        </h3>
        <p className="text-xs text-muted-foreground">
          A trip, a busy stretch, a game. Plan uses it to suggest what to finish beforehand.
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() =>
          window.dispatchEvent(new CustomEvent<JournalOpenDetail>(JOURNAL_OPEN_EVENT, { detail: { start: today } }))
        }
      >
        <Plus aria-hidden /> Add to journal
      </Button>
    </section>
  );
}
