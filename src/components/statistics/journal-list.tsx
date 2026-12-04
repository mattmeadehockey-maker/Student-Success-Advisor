"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { deleteJournalEntry } from "@/lib/journal/actions";
import { entriesForList, tagsIn, type JournalEntryView } from "@/lib/stats/journal-view";
import { cn } from "@/lib/utils";
import { JournalEntryDialog, type DialogCourse } from "./journal-dialog";
import { EntryCard, type CourseLabel } from "./journal-parts";

/** Every entry, newest first, with a tag filter and edit / delete on each. */
export function JournalList({
  entries,
  courses,
  currentSemesterId,
  timeZone,
}: {
  entries: JournalEntryView[];
  courses: DialogCourse[];
  currentSemesterId: string | null;
  timeZone: string;
}) {
  const [tag, setTag] = useState<string | null>(null);
  // The entry stays set while the box fades out, so its title doesn't flip to "New journal entry".
  const [editing, setEditing] = useState<JournalEntryView | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const labels = useMemo(() => new Map<string, CourseLabel>(courses.map((c) => [c.id, c])), [courses]);
  const tags = tagsIn(entries);
  // If the chosen tag disappears (its last entry was deleted or re-tagged), show everything again.
  const activeTag = tag !== null && tags.includes(tag) ? tag : null;
  const shown = entriesForList(entries, activeTag);

  function remove(id: string) {
    setError(null);
    startTransition(async () => {
      const result = await deleteJournalEntry(id);
      if (!result.ok) setError(result.message);
      setConfirming(null);
    });
  }

  if (entries.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No entries yet. Use <strong className="text-foreground">+ Journal entry</strong> at the top of the page to note
        a busy week, a trip, or anything else that may have affected your grades. Each entry gets a numbered marker on
        the charts above.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {tags.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by tag">
          {[null, ...tags].map((t) => (
            <button
              key={t ?? "all"}
              type="button"
              aria-pressed={activeTag === t}
              onClick={() => setTag(t)}
              className={cn(
                "inline-flex h-6 items-center rounded-full border px-2.5 text-xs font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                activeTag === t
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background hover:bg-muted",
              )}
            >
              {t ?? "All"}
            </button>
          ))}
        </div>
      )}
      <ul className="divide-y">
        {shown.map((entry) => (
          <li key={entry.id} className="py-3 first:pt-0 last:pb-0">
            <EntryCard
              entry={entry}
              courses={labels}
              timeZone={timeZone}
              actions={
                confirming === entry.id ? (
                  <>
                    <Button variant="destructive" size="xs" disabled={pending} onClick={() => remove(entry.id)}>
                      {pending ? "Deleting…" : "Delete"}
                    </Button>
                    <Button variant="ghost" size="xs" disabled={pending} onClick={() => setConfirming(null)}>
                      Keep
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`Edit entry ${entry.number}`}
                      onClick={() => {
                        setEditing(entry);
                        setEditOpen(true);
                      }}
                    >
                      <Pencil aria-hidden />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`Delete entry ${entry.number}`}
                      onClick={() => setConfirming(entry.id)}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </>
                )
              }
            />
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <JournalEntryDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        entry={editing}
        courses={courses}
        currentSemesterId={currentSemesterId}
        timeZone={timeZone}
      />
    </div>
  );
}
