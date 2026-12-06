"use client";

import { useId, useState, useTransition } from "react";
import { CourseDot } from "@/shared/components/course-chip";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/dialog";
import { createJournalEntry, updateJournalEntry } from "@/features/journal/lib/actions";
import { IMPACT_LABEL, JOURNAL_NOTE_MAX, JOURNAL_TAG_MAX, JOURNAL_TAGS } from "@/features/journal/lib/limits";
import type { JournalEntryView } from "@/features/journal/lib/journal-view";
import { cn } from "@/shared/lib/utils";
import { formatEntryTime } from "./journal-parts";

export interface DialogCourse {
  id: string;
  code: string;
  color: string;
  semesterId: string | null;
}

const FIELD =
  "w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        selected
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-background text-foreground hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

/**
 * The entry form. In `compact` mode (the floating journal panel) it is a quick capture: a tag and an optional note are
 * enough, and the rest (how it affected you, the courses, the dates) is folded under "More".
 */
export function EntryForm({
  entry,
  courses,
  currentSemesterId,
  timeZone,
  onDone,
  compact = false,
  defaultCourseIds,
  defaultStart,
  onSaved,
}: {
  entry: JournalEntryView | null;
  courses: DialogCourse[];
  currentSemesterId: string | null;
  timeZone: string;
  onDone: () => void;
  compact?: boolean;
  /** Courses to start selected (the course page the student is on). */
  defaultCourseIds?: string[];
  /** A day to start the event on (an upcoming trip, from Plan). */
  defaultStart?: string;
  /** Called with the new entry's id after a save, instead of onDone. */
  onSaved?: (id: string | undefined) => void;
}) {
  const [stamp] = useState(() => entry?.at ?? Date.now());
  const [note, setNote] = useState(entry?.note ?? "");
  const [tag, setTag] = useState(entry?.tag ?? "");
  const [impact, setImpact] = useState<JournalEntryView["impact"]>(entry?.impact ?? null);
  const [courseIds, setCourseIds] = useState<string[]>(entry?.courseIds ?? defaultCourseIds ?? []);
  const [eventStart, setEventStart] = useState(entry?.day ?? defaultStart ?? "");
  const [eventEnd, setEventEnd] = useState(entry?.endDay ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const noteId = useId();

  // This semester's courses, plus any course the entry already points at.
  const shown = courses.filter((c) => c.semesterId === currentSemesterId || courseIds.includes(c.id));
  const custom = tag !== "" && !(JOURNAL_TAGS as readonly string[]).includes(tag);

  function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    // A tag alone is enough in the quick panel: it becomes the note, as it does on Plan.
    const text = compact ? note.trim() || tag : note;
    if (compact && !text) return setError("Pick a tag or write a note.");
    startTransition(async () => {
      const input = { note: text, tag, impact, courseIds, eventStart: eventStart || null, eventEnd: eventEnd || null };
      const result = entry ? await updateJournalEntry(entry.id, input) : await createJournalEntry(input);
      if (!result.ok) return setError(result.message);
      if (onSaved) onSaved("id" in result && typeof result.id === "string" ? result.id : undefined);
      else onDone();
    });
  }

  const noteField = (
    <div className="space-y-1.5">
      <label htmlFor={noteId} className="label-caps">
        {compact ? "Note (optional with a tag)" : "What happened?"}
      </label>
      <textarea
        id={noteId}
        className={cn(FIELD, compact ? "min-h-16" : "min-h-24", "resize-y")}
        value={note}
        maxLength={JOURNAL_NOTE_MAX}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Three exams in two days, barely slept…"
        required={!compact}
        autoFocus={!compact}
      />
      {!compact && (
        <p className="text-right text-xs text-muted-foreground tabular-nums">
          {note.length}/{JOURNAL_NOTE_MAX}
        </p>
      )}
    </div>
  );

  const tagField = (
    <fieldset className="space-y-1.5">
      <legend className="label-caps">{compact ? "What kind of thing?" : "Tag"}</legend>
      <div className="flex flex-wrap gap-1.5">
        {JOURNAL_TAGS.map((t) => (
          <Chip key={t} selected={tag === t} onClick={() => setTag(tag === t ? "" : t)}>
            {t}
          </Chip>
        ))}
      </div>
      <input
        className={cn(FIELD, "h-8 py-1")}
        value={custom ? tag : ""}
        maxLength={JOURNAL_TAG_MAX}
        onChange={(e) => setTag(e.target.value)}
        placeholder="…or type your own tag"
        aria-label="Custom tag"
      />
    </fieldset>
  );

  const impactField = (
    <fieldset className="space-y-1.5">
      <legend className="label-caps">How did it affect you? (optional)</legend>
      <div className="flex flex-wrap gap-1.5">
        {(["positive", "neutral", "negative"] as const).map((i) => (
          <Chip key={i} selected={impact === i} onClick={() => setImpact(impact === i ? null : i)}>
            {IMPACT_LABEL[i]}
          </Chip>
        ))}
      </div>
    </fieldset>
  );

  const courseField = shown.length > 0 && (
    <fieldset className="space-y-1.5">
      <legend className="label-caps">Courses it was about (optional)</legend>
      <div className="flex flex-wrap gap-1.5">
        {shown.map((c) => (
          <Chip
            key={c.id}
            selected={courseIds.includes(c.id)}
            onClick={() =>
              setCourseIds(courseIds.includes(c.id) ? courseIds.filter((id) => id !== c.id) : [...courseIds, c.id])
            }
          >
            <CourseDot color={c.color} />
            {c.code}
          </Chip>
        ))}
      </div>
    </fieldset>
  );

  const dateField = (
    <fieldset className="space-y-1.5">
      <legend className="label-caps">When is it? (optional)</legend>
      <p className="text-xs text-muted-foreground">
        Leave blank for the day you write this. Pick a later date for something coming up.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="date"
          className={cn(FIELD, "h-8 w-auto py-1")}
          value={eventStart}
          onChange={(e) => setEventStart(e.target.value)}
          aria-label="Starts on"
        />
        <span className="text-xs text-muted-foreground">to</span>
        <input
          type="date"
          className={cn(FIELD, "h-8 w-auto py-1")}
          value={eventEnd}
          min={eventStart || undefined}
          onChange={(e) => setEventEnd(e.target.value)}
          disabled={!eventStart}
          aria-label="Ends on (optional)"
        />
      </div>
    </fieldset>
  );

  return (
    <form onSubmit={save} className="space-y-4">
      {!compact && (
        <div>
          <DialogTitle>{entry ? `Edit journal entry ${entry.number}` : "New journal entry"}</DialogTitle>
          <DialogDescription>
            {entry ? "Written" : "Will be saved as"} {formatEntryTime(stamp, timeZone)}.
          </DialogDescription>
        </div>
      )}

      {compact ? (
        <>
          {tagField}
          {noteField}
          <details className="group rounded-lg border px-3 py-2" open={!!defaultStart || undefined}>
            <summary className="cursor-pointer list-none text-sm font-medium">
              More <span className="font-normal text-muted-foreground">(how it affected you, courses, dates)</span>
            </summary>
            <div className="mt-3 space-y-4">
              {impactField}
              {courseField}
              {dateField}
            </div>
          </details>
        </>
      ) : (
        <>
          {noteField}
          {tagField}
          {impactField}
          {courseField}
          {dateField}
        </>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        {!compact && (
          <Button type="button" variant="ghost" onClick={onDone} disabled={pending}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}

/** The edit box (used from the journal panel's entries list). Its fields start fresh each time it opens. */
export function JournalEntryDialog({
  open,
  onOpenChange,
  entry,
  courses,
  currentSemesterId,
  timeZone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entry: JournalEntryView | null;
  courses: DialogCourse[];
  currentSemesterId: string | null;
  timeZone: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <EntryForm
          entry={entry}
          courses={courses}
          currentSemesterId={currentSemesterId}
          timeZone={timeZone}
          onDone={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
