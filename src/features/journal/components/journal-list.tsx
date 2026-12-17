"use client";

import { Pencil, Send, Trash2 } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { shareJournalEntry } from "@/shared/institution/student-actions";
import { deleteJournalEntry } from "@/features/journal/lib/actions";
import {
  coursesIn,
  entriesForList,
  entryAnchor,
  tagsIn,
  type EntryFilter,
  type JournalEntryView,
} from "@/features/journal/lib/journal-view";
import { IMPACT_LABEL } from "@/features/journal/lib/limits";
import { CourseDot } from "@/shared/components/course-chip";
import { cn } from "@/shared/lib/utils";
import { JournalEntryDialog, type DialogCourse } from "./journal-dialog";
import { EntryCard, type CourseLabel } from "./journal-parts";

function FilterChip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        pressed ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

const IMPACTS = ["positive", "neutral", "negative", "none"] as const;

/**
 * Every entry, newest first, with a tag filter and edit / delete on each. `fullFilters` (the Journal page) adds
 * filters by course and by how it affected you, and gives each entry an anchor that chart markers link to.
 */
export function JournalList({
  entries,
  courses,
  currentSemesterId,
  timeZone,
  fullFilters = false,
  canShare = false,
}: {
  entries: JournalEntryView[];
  courses: DialogCourse[];
  currentSemesterId: string | null;
  timeZone: string;
  fullFilters?: boolean;
  /** The student has an advisor, so each entry can be shared with them. */
  canShare?: boolean;
}) {
  const [tag, setTag] = useState<string | null>(null);
  const [courseId, setCourseId] = useState<string | null>(null);
  const [impact, setImpact] = useState<EntryFilter["impact"]>(null);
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
  const entryCourses = fullFilters ? coursesIn(entries).filter((id) => labels.has(id)) : [];
  const activeCourse = courseId !== null && entryCourses.includes(courseId) ? courseId : null;
  const shown = entriesForList(entries, {
    tag: activeTag,
    courseId: activeCourse,
    impact: fullFilters ? impact : null,
  });
  const filtered = activeTag !== null || activeCourse !== null || (fullFilters && impact !== null);

  function share(entry: JournalEntryView) {
    if (
      !window.confirm(
        `Share this entry with your advisor? They will see exactly this text:\n\n${entry.note.slice(0, 300)}`,
      )
    )
      return;
    setError(null);
    startTransition(async () => {
      const result = await shareJournalEntry(entry.id);
      setError(result.message);
    });
  }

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
        {fullFilters ? (
          <>No entries yet. Add one above: a busy week, a trip, or anything else that may affect your grades.</>
        ) : (
          <>
            No entries yet. Use the <strong className="text-foreground">Add</strong> view to note a busy week, a trip,
            or anything else that may affect your grades.
          </>
        )}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {tags.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by tag">
          {[null, ...tags].map((t) => (
            <FilterChip key={t ?? "all"} pressed={activeTag === t} onClick={() => setTag(t)}>
              {t ?? "All"}
            </FilterChip>
          ))}
        </div>
      )}
      {entryCourses.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by course">
          <FilterChip pressed={activeCourse === null} onClick={() => setCourseId(null)}>
            Any course
          </FilterChip>
          {entryCourses.map((id) => (
            <FilterChip key={id} pressed={activeCourse === id} onClick={() => setCourseId(id)}>
              <CourseDot color={labels.get(id)!.color} />
              {labels.get(id)!.code}
            </FilterChip>
          ))}
        </div>
      )}
      {fullFilters && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by how it affected you">
          <FilterChip pressed={impact === null} onClick={() => setImpact(null)}>
            Any effect
          </FilterChip>
          {IMPACTS.map((i) => (
            <FilterChip key={i} pressed={impact === i} onClick={() => setImpact(i)}>
              {i === "none" ? "Not set" : IMPACT_LABEL[i]}
            </FilterChip>
          ))}
        </div>
      )}
      {filtered && (
        <p className="text-xs text-muted-foreground" role="status">
          Showing {shown.length} of {entries.length} entries.
        </p>
      )}
      <ul className="divide-y">
        {shown.map((entry) => (
          <li
            key={entry.id}
            id={fullFilters ? entryAnchor(entry.number) : undefined}
            className="scroll-mt-16 py-3 first:pt-0 last:pb-0 target:rounded-md target:bg-primary/10 target:px-2"
          >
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
                    {canShare && (
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Share entry ${entry.number} with my advisor`}
                        onClick={() => share(entry)}
                      >
                        <Send aria-hidden />
                      </Button>
                    )}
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
