"use client";

import { ChevronDown, Loader2, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { deleteFile, readScannedFile, setFileKind, setFileShareable } from "@/features/files/actions";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/lib/utils";
import { nativeSelectClass } from "@/shared/ui/native-select";

const KINDS = [
  ["policy", "School policy"],
  ["handbook", "Handbook"],
  ["requirements", "Degree requirements"],
  ["other", "Other"],
] as const;

/** The scan warning, and an Options toggle that opens type, sharing and removal for one document. */
export function FileRowActions({
  id,
  kind,
  status,
  shareable,
  hosted,
}: {
  id: string;
  kind: string;
  status: string;
  shareable: boolean;
  hosted: boolean;
}) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const run = (fn: () => Promise<{ ok: boolean; message?: string }>) =>
    start(async () => {
      const r = await fn();
      setNote(r.ok ? null : (r.message ?? "That didn't work. Try again."));
    });

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`file-options-${id}`}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        Options
        <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {(status === "needs_ocr" || open || note) && (
        <div id={`file-options-${id}`} className="basis-full space-y-2.5 pt-1 text-sm">
          {status === "needs_ocr" && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5">
              <p className="min-w-0 flex-1 basis-60">
                This file is a scan, so there is no text to search yet.{" "}
                {hosted
                  ? "Reading it with AI uses 1 of your 5 weekly document reads."
                  : "Reading it with AI uses your Google key."}
              </p>
              <Button type="button" size="sm" disabled={pending} onClick={() => run(() => readScannedFile(id))}>
                {pending && <Loader2 className="animate-spin" aria-hidden />} Read it with AI
              </Button>
            </div>
          )}
          {open && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-muted/50 p-2.5">
              <label className="flex items-center gap-2 text-muted-foreground">
                Type
                <select
                  value={kind}
                  disabled={pending}
                  onChange={(e) => run(() => setFileKind(id, e.currentTarget.value))}
                  className={cn(nativeSelectClass, "h-8 w-44 text-sm text-foreground")}
                >
                  {KINDS.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 text-muted-foreground">
                <input
                  type="checkbox"
                  checked={shareable}
                  disabled={pending}
                  onChange={(e) => run(() => setFileShareable(id, e.currentTarget.checked))}
                />
                May help other students
              </label>
              <span className="flex-1" />
              {confirmDelete ? (
                <span className="flex items-center gap-2">
                  <span className="text-muted-foreground">Remove it for good?</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={pending}
                    onClick={() => run(() => deleteFile(id))}
                  >
                    Remove
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
                    Keep
                  </Button>
                </span>
              ) : (
                <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmDelete(true)}>
                  <Trash2 aria-hidden /> Remove
                </Button>
              )}
            </div>
          )}
          {note && <p className="text-destructive">{note}</p>}
        </div>
      )}
    </>
  );
}
