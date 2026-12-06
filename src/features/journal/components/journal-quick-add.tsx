"use client";

import { useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { EntryForm, type DialogCourse } from "@/features/journal/components/journal-dialog";
import { deleteJournalEntry } from "@/features/journal/lib/actions";
import { SectionHeader } from "@/shared/components/section-header";

/** What shows after a quick entry is saved: what it's used for, the payoff so far, and Add another / Undo / Done. */
export function SavedNotice({
  payoff,
  savedId,
  onAnother,
  onUndone,
  onDone,
}: {
  payoff: string | null;
  savedId: string | undefined;
  onAnother: () => void;
  onUndone: () => void;
  onDone?: () => void;
}) {
  const [undoError, setUndoError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const undo = (id: string) => {
    setUndoError(null);
    startTransition(async () => {
      const result = await deleteJournalEntry(id);
      if (result.ok) onUndone();
      else setUndoError(result.message);
    });
  };
  return (
    <div className="space-y-3" role="status">
      <p className="text-sm font-medium">Saved to your journal.</p>
      <p className="text-xs text-muted-foreground">
        It counts in your plan and appears as a marker on the Insights charts.
      </p>
      {payoff && <p className="text-sm">{payoff} A pattern, not proof of cause.</p>}
      {undoError && (
        <p role="alert" className="text-sm text-destructive">
          {undoError}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={onAnother}>
          Add another
        </Button>
        {savedId && (
          <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => undo(savedId)}>
            {pending ? "Undoing…" : "Undo"}
          </Button>
        )}
        {onDone && (
          <Button type="button" size="sm" variant="ghost" onClick={onDone}>
            Done
          </Button>
        )}
      </div>
    </div>
  );
}

/**
 * The Journal page's quick add: the same short form as the floating button's panel, inline on the page so it works
 * on a phone without a pop-up. A tag alone is enough.
 */
export function JournalQuickAdd({
  courses,
  currentSemesterId,
  timeZone,
  payoff,
}: {
  courses: DialogCourse[];
  currentSemesterId: string | null;
  timeZone: string;
  payoff: string | null;
}) {
  const [form, setForm] = useState(0); // bumped to start a fresh form
  const [saved, setSaved] = useState<{ id: string | undefined } | null>(null);
  const fresh = () => {
    setSaved(null);
    setForm((n) => n + 1);
  };
  return (
    <section aria-labelledby="journal-add-title" className="ui-box">
      <SectionHeader id="journal-add-title" title="Add an entry" />
      {saved ? (
        <SavedNotice payoff={payoff} savedId={saved.id} onAnother={fresh} onUndone={fresh} />
      ) : (
        <EntryForm
          key={form}
          compact
          entry={null}
          courses={courses}
          currentSemesterId={currentSemesterId}
          timeZone={timeZone}
          onDone={fresh}
          onSaved={(id) => setSaved({ id })}
        />
      )}
    </section>
  );
}
