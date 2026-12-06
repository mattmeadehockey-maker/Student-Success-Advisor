"use client";

import { AlertTriangle } from "lucide-react";
import { startTransition, useActionState } from "react";
import { Button } from "@/shared/ui/button";
import type { FieldCheck } from "@/features/data/transcript/crosscheck";
import { resolveTranscriptMismatch } from "@/features/data/transcript/actions";

/**
 * One difference between the transcript and the app ("Final grade: transcript A-, app B+"), with the choice of
 * which value to keep. Keeping the app's value is an override: it is saved and shown as overridden.
 */
export function MismatchControls({
  rowId,
  field,
  check,
}: {
  rowId: string;
  field: "grade" | "credits";
  check: FieldCheck;
}) {
  const [state, action, pending] = useActionState(resolveTranscriptMismatch, null);
  const what = field === "grade" ? "Final grade" : "Credits";
  const send = (choice: "transcript" | "app" | "clear") => {
    const fd = new FormData();
    fd.set("transcriptCourseId", rowId);
    fd.set("field", field);
    fd.set("choice", choice);
    startTransition(() => action(fd));
  };

  return (
    <div className="mt-1 space-y-1 text-xs">
      {check.choice === null ? (
        <>
          <p className="flex items-start gap-1.5 text-amber-700 dark:text-amber-500">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <span>
              {what} doesn&apos;t match: your transcript says <strong>{check.transcript}</strong>, the app says{" "}
              <strong>{check.app}</strong>.
            </span>
          </p>
          <div className="flex flex-wrap gap-2 pl-5">
            <Button type="button" size="xs" variant="outline" disabled={pending} onClick={() => send("transcript")}>
              Keep the transcript&apos;s {check.transcript}
            </Button>
            <Button type="button" size="xs" variant="outline" disabled={pending} onClick={() => send("app")}>
              Use the app&apos;s {check.app}
            </Button>
          </div>
        </>
      ) : (
        <p className="flex flex-wrap items-center gap-x-2 text-muted-foreground">
          {check.choice === "app" ? (
            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-medium text-amber-700 dark:text-amber-500">
              Overridden
            </span>
          ) : (
            <span className="rounded bg-muted px-1.5 py-0.5 font-medium">Checked</span>
          )}
          <span>
            {what}: using{" "}
            {check.choice === "app"
              ? `the app's ${check.app} (transcript says ${check.transcript})`
              : `the transcript's ${check.transcript} (app says ${check.app})`}
          </span>
          <button
            type="button"
            disabled={pending}
            onClick={() => send("clear")}
            className="underline underline-offset-4 hover:text-foreground"
          >
            Undo
          </button>
        </p>
      )}
      {state && !state.ok && (
        <p role="alert" className="pl-5 text-destructive">
          {state.message}
        </p>
      )}
    </div>
  );
}
