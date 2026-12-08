"use client";

import { Check, Pencil, X } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { CourseDot } from "@/shared/components/course-chip";
import { Input } from "@/shared/ui/input";
import { updateDisplayName } from "../actions";

/**
 * The course's name in its page header, with a pencil to give it a nickname right there. Enter saves, Escape cancels;
 * a saved nickname gets a "use the official name" link. The same field also lives in the course's settings.
 */
export function CourseNameEdit({
  courseId,
  color,
  label,
  officialCode,
  displayName,
  officialTitle,
}: {
  courseId: string;
  color: string;
  /** The name shown now: the nickname, or the official code. */
  label: string;
  officialCode: string;
  displayName: string | null;
  /** The official course title next to the name when there is one (never a section code). */
  officialTitle: string | null;
}) {
  const [editing, setEditing] = useState(false);
  const [pending, startSave] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);
  const submit = (reset: boolean) => {
    const fd = new FormData();
    fd.set("courseId", courseId);
    fd.set("displayName", input.current?.value ?? "");
    if (reset) fd.set("reset", "1");
    startSave(async () => {
      const result = await updateDisplayName(null, fd);
      if (result.ok) {
        setError(null);
        setEditing(false);
      } else setError(result.message);
    });
  };

  if (editing)
    return (
      <div className="flex flex-wrap items-center gap-2">
        <CourseDot color={color} className="size-3" />
        <Input
          ref={input}
          defaultValue={displayName ?? ""}
          placeholder={officialCode}
          aria-label="Course nickname"
          autoComplete="off"
          maxLength={60}
          className="h-9 w-64 rounded-full px-4 text-base"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit(false);
            }
            if (e.key === "Escape") setEditing(false);
          }}
        />
        <button
          type="button"
          onClick={() => submit(false)}
          disabled={pending}
          aria-label="Save nickname"
          className="inline-flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-60"
        >
          <Check className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          aria-label="Cancel"
          className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" aria-hidden />
        </button>
        {displayName !== null && (
          <button
            type="button"
            onClick={() => submit(true)}
            disabled={pending}
            className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
          >
            Use the official name ({officialCode})
          </button>
        )}
        {error && (
          <span role="status" className="text-xs text-destructive">
            {error}
          </span>
        )}
      </div>
    );

  return (
    <div className="group/name flex min-w-0 items-center gap-2.5">
      <CourseDot color={color} className="size-3 shrink-0" />
      <span className="truncate">{label}</span>
      {displayName !== null && (
        <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium tracking-normal text-muted-foreground">
          {officialCode}
        </span>
      )}
      {officialTitle && displayName === null && (
        <span className="truncate text-base font-normal text-muted-foreground">{officialTitle}</span>
      )}
      <button
        type="button"
        onClick={() => setEditing(true)}
        aria-label={displayName === null ? "Give this course a nickname" : "Edit nickname"}
        title="Nickname"
        className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground/70 transition-colors hover:bg-muted hover:text-foreground"
      >
        <Pencil className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}
