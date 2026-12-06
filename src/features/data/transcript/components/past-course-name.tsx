"use client";

import { Pencil } from "lucide-react";
import { startTransition, useActionState, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { updateTranscriptCourseName } from "@/features/data/transcript/actions";

/**
 * A past course's name with a small "Rename" control: the same nickname idea as a current course. The name shown is
 * the student's own (if set), otherwise the official title; the official code goes on its own line beneath it.
 */
export function PastCourseName({
  id,
  label,
  officialTitle,
  displayName,
}: {
  id: string;
  /** What to show: the nickname, or the official title when there is none. */
  label: string;
  /** The official title, shown as the field's placeholder (what "Reset" goes back to). */
  officialTitle: string;
  displayName: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(updateTranscriptCourseName, null);
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5">
        <span className="truncate font-medium">{label}</span>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label={`Rename ${label}`}
          aria-expanded={open}
          className="text-muted-foreground hover:text-foreground"
        >
          <Pencil className="size-3" aria-hidden />
        </button>
      </div>
      {open && (
        <form
          className="mt-1 flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
            startTransition(() => action(fd));
          }}
        >
          <input type="hidden" name="transcriptCourseId" value={id} />
          <Input
            name="displayName"
            aria-label="Display name"
            key={displayName ?? ""}
            defaultValue={displayName ?? ""}
            placeholder={officialTitle}
            autoComplete="off"
            className="h-8 max-w-56"
          />
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "Saving…" : "Save"}
          </Button>
          {displayName !== null && (
            <button
              type="submit"
              name="reset"
              value="1"
              disabled={pending}
              className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              Reset to official title
            </button>
          )}
          {state && (
            <span
              role={state.ok ? "status" : "alert"}
              className={state.ok ? "text-xs text-muted-foreground" : "text-xs text-destructive"}
            >
              {state.message}
            </span>
          )}
        </form>
      )}
    </div>
  );
}
