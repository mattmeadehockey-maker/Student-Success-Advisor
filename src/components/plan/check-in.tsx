"use client";

import { useState, useTransition } from "react";
import { CourseDot } from "@/components/course-chip";
import { Button } from "@/components/ui/button";
import { createJournalEntry } from "@/lib/journal/actions";
import { JOURNAL_TAG_MAX, JOURNAL_TAGS } from "@/lib/journal/limits";
import { cn } from "@/lib/utils";

const FIELD =
  "rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

/**
 * "Anything unusual coming up?": saves a journal entry whose event date is in the future, so Plan (and the
 * Statistics journal) can use it. The note is optional here; with none, the tag is used as the note.
 */
export function CheckIn({
  courses,
  today,
}: {
  courses: { id: string; code: string; color: string }[];
  /** "YYYY-MM-DD" in the student's time zone. */
  today: string;
}) {
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [tag, setTag] = useState("");
  const [courseIds, setCourseIds] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const custom = tag !== "" && !(JOURNAL_TAGS as readonly string[]).includes(tag);

  function save(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (!start) return setMessage({ ok: false, text: "Pick the day it starts." });
    if (!tag) return setMessage({ ok: false, text: "Pick a tag, or type your own." });
    startTransition(async () => {
      const result = await createJournalEntry({
        note: note.trim() || tag,
        tag,
        impact: null,
        courseIds,
        eventStart: start,
        eventEnd: end || null,
      });
      if (result.ok) {
        setMessage({ ok: true, text: "Saved. It will count in your plan and in your journal." });
        setStart("");
        setEnd("");
        setTag("");
        setCourseIds([]);
        setNote("");
      } else setMessage({ ok: false, text: result.message });
    });
  }

  return (
    <section id="check-in" aria-labelledby="check-in-title" className="scroll-mt-16 rounded-md border bg-card p-4">
      <h3 id="check-in-title" className="text-sm font-bold">
        Anything unusual coming up?
      </h3>
      <p className="text-xs text-muted-foreground">
        A trip, a busy stretch, a game. Plan uses it to suggest what to finish beforehand.
      </p>
      <form onSubmit={save} className="mt-3 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            className={FIELD}
            value={start}
            min={today}
            onChange={(e) => setStart(e.target.value)}
            aria-label="Starts on"
          />
          <span className="text-xs text-muted-foreground">to</span>
          <input
            type="date"
            className={FIELD}
            value={end}
            min={start || today}
            disabled={!start}
            onChange={(e) => setEnd(e.target.value)}
            aria-label="Ends on (optional)"
          />
          <span className="text-xs text-muted-foreground">(end is optional)</span>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Tag">
          {JOURNAL_TAGS.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tag === t}
              onClick={() => setTag(tag === t ? "" : t)}
              className={cn(
                "inline-flex h-7 items-center rounded-full border px-3 text-xs font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                tag === t
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background hover:bg-muted",
              )}
            >
              {t}
            </button>
          ))}
          <input
            className={cn(FIELD, "h-7 w-36 rounded-full py-0 text-xs")}
            value={custom ? tag : ""}
            maxLength={JOURNAL_TAG_MAX}
            onChange={(e) => setTag(e.target.value)}
            placeholder="…or your own tag"
            aria-label="Custom tag"
          />
        </div>
        {courses.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Classes it affects (optional)">
            <span className="text-xs text-muted-foreground">Affects (optional):</span>
            {courses.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={courseIds.includes(c.id)}
                onClick={() =>
                  setCourseIds(courseIds.includes(c.id) ? courseIds.filter((id) => id !== c.id) : [...courseIds, c.id])
                }
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  courseIds.includes(c.id)
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background hover:bg-muted",
                )}
              >
                <CourseDot color={c.color} />
                {c.code}
              </button>
            ))}
          </div>
        )}
        <input
          className={cn(FIELD, "w-full")}
          value={note}
          maxLength={200}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Note (optional)"
          aria-label="Note (optional)"
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "Saving…" : "Save"}
          </Button>
          {message && (
            <p role={message.ok ? "status" : "alert"} className={cn("text-sm", !message.ok && "text-destructive")}>
              {message.text}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
