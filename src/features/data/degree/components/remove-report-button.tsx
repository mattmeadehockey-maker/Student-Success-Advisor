"use client";

import { Loader2, Trash2 } from "lucide-react";
import { useTransition } from "react";
import { removeDegreeReport } from "@/features/data/degree/actions";

/** Removes one uploaded degree progress report after a confirm. */
export function RemoveReportButton({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!window.confirm(`Remove "${name}"? Your Degree tab will use your previous report, if any.`)) return;
        start(async () => {
          await removeDegreeReport(id);
        });
      }}
      className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
      aria-label={`Remove ${name}`}
    >
      {pending ? (
        <Loader2 className="size-3.5 animate-spin" aria-hidden />
      ) : (
        <Trash2 className="size-3.5" aria-hidden />
      )}
      Remove
    </button>
  );
}
