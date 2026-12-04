"use client";

import { Pencil } from "lucide-react";
import { startTransition, useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updateTranscriptCourseName } from "@/lib/transcript/actions";

/** A past course's name with a small "Rename" control: the same display name idea as a current course. */
export function PastCourseName({
  id,
  label,
  officialCode,
  displayName,
}: {
  id: string;
  label: string;
  officialCode: string;
  displayName: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(updateTranscriptCourseName, null);
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5">
        <span className="font-medium">{label}</span>
        {displayName !== null && <span className="text-xs text-muted-foreground">{officialCode}</span>}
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
            placeholder={officialCode}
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
              Reset to official name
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
