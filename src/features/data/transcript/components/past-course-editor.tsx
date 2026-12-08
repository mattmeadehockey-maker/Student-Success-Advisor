"use client";

import { Pencil } from "lucide-react";
import Link from "next/link";
import { startTransition, useActionState, useId, useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { PAST_NOTE_MAX } from "@/features/data/transcript/past-limits";
import { removePastCourseAction, savePastCourse, trackPastCourseAction } from "@/features/data/transcript/past-actions";

/**
 * The hand-entry controls on a past course's card: change its grade, credits and note, start tracking its
 * assignments and scores (or open them, once tracked), and remove a course you added yourself.
 */
export function PastCourseEditor({
  id,
  code,
  title,
  grade,
  credits,
  notes,
  manual,
  matchedId,
  canTrack,
  defaultOpen = false,
}: {
  id: string;
  code: string;
  title: string;
  grade: string | null;
  credits: number;
  notes: string | null;
  manual: boolean;
  matchedId: string | null;
  /** Letter and pass/fail courses can track assignments; a withdrawal or transfer can't. */
  canTrack: boolean;
  /** Start with the edit form showing (the row's pencil already asked for it). */
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [state, action, pending] = useActionState(savePastCourse, null);
  const [busy, startBusy] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; message: string } | void>) =>
    startBusy(async () => {
      const r = await fn();
      if (r && !r.ok) setMessage(r.message);
    });

  return (
    <div className="space-y-2 text-sm">
      {notes && !open && <p className="rounded-sm bg-muted/60 px-2 py-1 text-xs whitespace-pre-line">{notes}</p>}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
        >
          <Pencil className="size-3" aria-hidden /> {open ? "Close" : "Edit grade, credits, note"}
        </button>
        {matchedId ? (
          <Link href={`/courses/${matchedId}`} className="text-primary underline-offset-4 hover:underline">
            Open assignments and scores
          </Link>
        ) : (
          canTrack && (
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => trackPastCourseAction(id))}
              className="text-primary underline-offset-4 hover:underline disabled:opacity-50"
            >
              {busy ? "Opening…" : "Track assignments and scores"}
            </button>
          )
        )}
        {manual && !matchedId && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (window.confirm(`Remove ${code} from your past courses?`)) run(() => removePastCourseAction(id));
            }}
            className="text-muted-foreground underline underline-offset-4 hover:text-destructive disabled:opacity-50"
          >
            Remove
          </button>
        )}
        {message && (
          <span role="alert" className="text-destructive">
            {message}
          </span>
        )}
      </div>
      {open && (
        <form
          className="grid gap-2 rounded-md border bg-muted/30 p-2"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            startTransition(() => action(fd));
          }}
        >
          <input type="hidden" name="transcriptCourseId" value={id} />
          {manual ? (
            <div className="grid grid-cols-[6rem_1fr] gap-2">
              <Field label="Code" name="code" defaultValue={code} />
              <Field label="Title" name="title" defaultValue={title} />
            </div>
          ) : (
            <>
              <input type="hidden" name="code" value={code} />
              <input type="hidden" name="title" value={title} />
            </>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Field label="Final grade" name="grade" defaultValue={grade ?? ""} placeholder="A-, P, W…" />
            <Field label="Credits" name="credits" defaultValue={String(credits)} inputMode="decimal" />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`note-${id}`} className="text-xs">
              Note (only you see it)
            </Label>
            <textarea
              id={`note-${id}`}
              name="notes"
              defaultValue={notes ?? ""}
              maxLength={PAST_NOTE_MAX}
              rows={3}
              className="w-full rounded-lg border border-input bg-transparent px-2 py-1.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            What you type here counts for your GPA in place of the transcript&apos;s value.
          </p>
          <div className="flex items-center gap-2">
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </Button>
            {state && (
              <span role={state.ok ? "status" : "alert"} className={state.ok ? "text-xs" : "text-xs text-destructive"}>
                {state.message}
              </span>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

function Field({
  label,
  name,
  defaultValue,
  placeholder,
  inputMode,
}: {
  label: string;
  name: string;
  defaultValue: string;
  placeholder?: string;
  inputMode?: "decimal";
}) {
  const fieldId = useId();
  return (
    <div className="space-y-1">
      <Label htmlFor={fieldId} className="text-xs">
        {label}
      </Label>
      <Input
        id={fieldId}
        name={name}
        defaultValue={defaultValue}
        placeholder={placeholder}
        inputMode={inputMode}
        autoComplete="off"
        className="h-8"
      />
    </div>
  );
}
