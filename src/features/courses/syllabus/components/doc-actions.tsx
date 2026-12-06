"use client";

import { Loader2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import type { ActionResult } from "@/features/courses/actions";
import { discardSyllabus, retryExtraction } from "@/features/courses/syllabus/actions";

/** "Read again" and "Discard upload" for a syllabus that failed or is stuck. */
export function DocActions({ docId, canRetry }: { docId: string; canRetry: boolean }) {
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<"retry" | "discard" | null>(null);
  const [result, setResult] = useState<ActionResult | null>(null);

  const run = (kind: "retry" | "discard") => {
    if (
      kind === "discard" &&
      !window.confirm("Discard this upload? The PDF and what was read from it will be deleted.")
    )
      return;
    setBusy(kind);
    startTransition(async () => {
      const r = kind === "retry" ? await retryExtraction(docId) : await discardSyllabus(docId);
      setResult(r);
      setBusy(null);
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {canRetry && (
        <Button onClick={() => run("retry")} disabled={pending}>
          {busy === "retry" && <Loader2 className="animate-spin" aria-hidden />}
          {busy === "retry" ? "Reading syllabus…" : "Read again"}
        </Button>
      )}
      <Button variant="outline" onClick={() => run("discard")} disabled={pending}>
        Discard upload
      </Button>
      {result && !result.ok && (
        <span role="alert" className="text-sm text-destructive">
          {result.message}
        </span>
      )}
    </div>
  );
}
