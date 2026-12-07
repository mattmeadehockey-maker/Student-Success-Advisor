"use client";

import { CalendarPlus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/dialog";
import { nativeSelectClass } from "@/shared/ui/native-select";
import { addCalendarEvent, removeCalendarEvent } from "@/features/planner/plan/events-actions";
import { EVENT_TITLE_MAX } from "@/features/planner/plan/events-limits";
import { cn } from "@/shared/lib/utils";

const FIELD =
  "w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

const TYPES = [
  { id: "other", label: "Event or deadline" },
  { id: "exam", label: "Exam" },
  { id: "no-class", label: "No class" },
] as const;

function EventForm({
  courses,
  today,
  onClose,
}: {
  courses: { id: string; code: string }[];
  today: string;
  onClose: () => void;
}) {
  const [title, setTitle] = useState("");
  const [courseId, setCourseId] = useState(courses[0]?.id ?? "");
  const [date, setDate] = useState(today);
  const [type, setType] = useState<(typeof TYPES)[number]["id"]>("other");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await addCalendarEvent({ courseId, title, date, type });
      if (result.ok) onClose();
      else setError(result.message);
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <DialogTitle>Add an event</DialogTitle>
        <DialogDescription>
          It shows on your calendar and in the Plan. Pick a course, or no course for something personal.
        </DialogDescription>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="event-title" className="label-caps">
          Name
        </label>
        <input
          id="event-title"
          className={FIELD}
          value={title}
          maxLength={EVENT_TITLE_MAX}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Midterm review session"
          required
          autoFocus
        />
      </div>
      <div className="flex flex-wrap gap-3">
        <div className="min-w-40 flex-1 space-y-1.5">
          <label htmlFor="event-course" className="label-caps">
            Course
          </label>
          <select
            id="event-course"
            className={cn(nativeSelectClass, "w-full")}
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code}
              </option>
            ))}
            <option value="">No course (personal)</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="event-date" className="label-caps">
            Day
          </label>
          <input
            id="event-date"
            type="date"
            className={cn(FIELD, "w-auto")}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <span className="label-caps">Kind</span>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Kind of event">
          {TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={type === t.id}
              onClick={() => setType(t.id)}
              className={cn(
                "rounded-full border px-3 py-1 text-sm",
                type === t.id ? "border-primary bg-primary/10 font-medium" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        {type === "exam" && (
          <p className="text-xs text-muted-foreground">Exams count toward busy weeks and get a prep start date.</p>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Adding…" : "Add event"}
        </Button>
      </div>
    </form>
  );
}

/** "Add event" on the Calendar: a name, a course, a day and what kind of date it is. */
export function AddEventButton({ courses, today }: { courses: { id: string; code: string }[]; today: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <CalendarPlus aria-hidden /> Add event
      </Button>
      {open && (
        <Dialog open onOpenChange={setOpen}>
          <DialogContent>
            <EventForm courses={courses} today={today} onClose={() => setOpen(false)} />
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

/** Takes an event off the calendar (on the List view, next to each date). */
export function RemoveEventButton({ id, title }: { id: string; title: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="ghost"
      size="xs"
      disabled={pending}
      aria-label={`Remove ${title}`}
      title="Remove this event"
      onClick={() => {
        if (window.confirm(`Remove "${title}" from your calendar?`))
          startTransition(() => void removeCalendarEvent(id));
      }}
    >
      <Trash2 aria-hidden />
    </Button>
  );
}
