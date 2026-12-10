"use client";

import { CalendarPlus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/dialog";
import { nativeSelectClass } from "@/shared/ui/native-select";
import { addCalendarEvent, removeCalendarEvent, updateCalendarEvent } from "@/features/planner/plan/events-actions";
import { EVENT_LOCATION_MAX, EVENT_NOTES_MAX, EVENT_TITLE_MAX } from "@/features/planner/plan/events-limits";
import { EVENT_LABEL_INFO, type EventLabel } from "@/features/planner/data/personal";
import type { MyEvent } from "@/features/planner/data/timeline";
import { cn } from "@/shared/lib/utils";

const FIELD =
  "w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

const TYPES = [
  { id: "other", label: "Event" },
  { id: "exam", label: "Exam" },
  { id: "no-class", label: "No class" },
] as const;

const REPEATS = [
  { id: "none", label: "Does not repeat" },
  { id: "daily", label: "Every day" },
  { id: "weekly", label: "Every week" },
  { id: "monthly", label: "Every month" },
] as const;

export interface EventDraft {
  /** The saved event's id when editing; absent for a new one. */
  id?: string;
  title: string;
  /** "c:<course id>" or "l:<label>". */
  who: string;
  date: string;
  endDate: string;
  startTime: string;
  endTime: string;
  type: (typeof TYPES)[number]["id"];
  location: string;
  notes: string;
  repeat: (typeof REPEATS)[number]["id"];
  repeatUntil: string;
}

/** A draft for editing a saved event. */
export function draftFromEvent(e: MyEvent, title: string, type: EventDraft["type"]): EventDraft {
  return {
    id: e.id,
    title,
    who: e.courseId ? `c:${e.courseId}` : `l:${e.label}`,
    date: e.date,
    endDate: e.endDate ?? "",
    startTime: e.startTime ?? "",
    endTime: e.endTime ?? "",
    type,
    location: e.location ?? "",
    notes: e.notes ?? "",
    repeat: e.repeat,
    repeatUntil: e.repeatUntil ?? "",
  };
}

export function blankDraft(date: string): EventDraft {
  return {
    title: "",
    who: "l:personal",
    date,
    endDate: "",
    startTime: "",
    endTime: "",
    type: "other",
    location: "",
    notes: "",
    repeat: "none",
    repeatUntil: "",
  };
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="label-caps">
        {label}
      </label>
      {children}
    </div>
  );
}

/** The event form: name, when (all day or times, multi-day), repeat, course or label, kind, location and notes. */
export function EventForm({
  courses,
  draft,
  onClose,
}: {
  courses: { id: string; code: string }[];
  draft: EventDraft;
  onClose: () => void;
}) {
  const [d, setD] = useState(draft);
  const [allDay, setAllDay] = useState(!draft.startTime);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const set = <K extends keyof EventDraft>(k: K, v: EventDraft[K]) => setD((p) => ({ ...p, [k]: v }));
  const editing = Boolean(draft.id);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const input = {
      courseId: d.who.startsWith("c:") ? d.who.slice(2) : "",
      label: (d.who.startsWith("l:") ? d.who.slice(2) : "personal") as EventLabel,
      title: d.title,
      date: d.date,
      endDate: d.endDate,
      startTime: allDay ? "" : d.startTime,
      endTime: allDay ? "" : d.endTime,
      type: d.type,
      location: d.location,
      notes: d.notes,
      repeat: d.repeat,
      repeatUntil: d.repeatUntil,
    };
    startTransition(async () => {
      const result = draft.id ? await updateCalendarEvent(draft.id, input) : await addCalendarEvent(input);
      if (result.ok) onClose();
      else setError(result.message);
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <DialogTitle>{editing ? "Edit event" : "New event"}</DialogTitle>
        <DialogDescription className="sr-only">Details for the event on your calendar.</DialogDescription>
      </div>
      <input
        id="event-title"
        aria-label="Event name"
        className={cn(FIELD, "text-base")}
        value={d.title}
        maxLength={EVENT_TITLE_MAX}
        onChange={(e) => set("title", e.target.value)}
        placeholder="Add a title"
        required
        autoFocus
      />

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="event-date" className="label-caps w-14 shrink-0">
            Starts
          </label>
          <input
            id="event-date"
            type="date"
            className={cn(FIELD, "w-44")}
            value={d.date}
            onChange={(e) => set("date", e.target.value)}
            required
          />
          {!allDay && (
            <input
              aria-label="Start time"
              type="time"
              className={cn(FIELD, "w-32")}
              value={d.startTime}
              onChange={(e) => set("startTime", e.target.value)}
              required
            />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="event-end" className="label-caps w-14 shrink-0">
            Ends
          </label>
          <input
            id="event-end"
            type="date"
            className={cn(FIELD, "w-44")}
            value={d.endDate || d.date}
            min={d.date}
            onChange={(e) => set("endDate", e.target.value)}
          />
          {!allDay && (
            <input
              aria-label="End time"
              type="time"
              className={cn(FIELD, "w-32")}
              value={d.endTime}
              onChange={(e) => set("endTime", e.target.value)}
            />
          )}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={allDay}
            onChange={(e) => {
              setAllDay(e.target.checked);
              if (!e.target.checked && !d.startTime) set("startTime", "09:00");
            }}
          />
          All day
        </label>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-40 flex-1">
          <Field id="event-repeat" label="Repeat">
            <select
              id="event-repeat"
              className={cn(nativeSelectClass, "w-full")}
              value={d.repeat}
              onChange={(e) => set("repeat", e.target.value as EventDraft["repeat"])}
            >
              {REPEATS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {d.repeat !== "none" && (
          <Field id="event-until" label="Until (optional)">
            <input
              id="event-until"
              type="date"
              className={cn(FIELD, "w-auto")}
              value={d.repeatUntil}
              min={d.date}
              onChange={(e) => set("repeatUntil", e.target.value)}
            />
          </Field>
        )}
      </div>

      <Field id="event-who" label="Course or label">
        <select
          id="event-who"
          className={cn(nativeSelectClass, "w-full")}
          value={d.who}
          onChange={(e) => set("who", e.target.value)}
        >
          {courses.length > 0 && (
            <optgroup label="Courses">
              {courses.map((c) => (
                <option key={c.id} value={`c:${c.id}`}>
                  {c.code}
                </option>
              ))}
            </optgroup>
          )}
          <optgroup label="Labels">
            {(Object.keys(EVENT_LABEL_INFO) as EventLabel[]).map((k) => (
              <option key={k} value={`l:${k}`}>
                {EVENT_LABEL_INFO[k].label}
              </option>
            ))}
          </optgroup>
        </select>
      </Field>

      <div className="space-y-1.5">
        <span className="label-caps">Kind</span>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Kind of event">
          {TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={d.type === t.id}
              onClick={() => set("type", t.id)}
              className={cn(
                "rounded-full border px-3 py-1 text-sm",
                d.type === t.id ? "border-primary bg-primary/10 font-medium" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        {d.type === "exam" && (
          <p className="text-xs text-muted-foreground">Exams count toward busy weeks and get a prep start date.</p>
        )}
      </div>

      <Field id="event-location" label="Location">
        <input
          id="event-location"
          className={FIELD}
          value={d.location}
          maxLength={EVENT_LOCATION_MAX}
          onChange={(e) => set("location", e.target.value)}
          placeholder="Add a location"
        />
      </Field>
      <Field id="event-notes" label="Notes">
        <textarea
          id="event-notes"
          className={cn(FIELD, "min-h-20")}
          value={d.notes}
          maxLength={EVENT_NOTES_MAX}
          onChange={(e) => set("notes", e.target.value)}
          placeholder="Add details"
        />
      </Field>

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
          {pending ? "Saving…" : editing ? "Save" : "Add event"}
        </Button>
      </div>
    </form>
  );
}

/** "New event" on the List view of the Calendar. */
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
            <EventForm courses={courses} draft={blankDraft(today)} onClose={() => setOpen(false)} />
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
