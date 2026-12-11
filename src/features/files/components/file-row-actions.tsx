"use client";

import { Loader2, Trash2 } from "lucide-react";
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

/** Type, sharing and removal for one document; a scanned one also gets the "read it with AI" step. */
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
  const [note, setNote] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const run = (fn: () => Promise<{ ok: boolean; message?: string }>) =>
    start(async () => {
      const r = await fn();
      setNote(r.ok ? null : (r.message ?? "That didn't work. Try again."));
    });

  return (
    <div className="mt-2 space-y-2 text-sm">
      {status === "needs_ocr" && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5">
          <p>
            This file is a scan, so there is no text to search yet.{" "}
            {hosted
              ? "Reading it with AI uses 1 of your 5 weekly document reads."
              : "Reading it with AI uses your Google key."}
          </p>
          <Button
            type="button"
            size="sm"
            className="mt-2"
            disabled={pending}
            onClick={() => run(() => readScannedFile(id))}
          >
            {pending && <Loader2 className="animate-spin" aria-hidden />} Read it with AI
          </Button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Type of document"
          value={kind}
          disabled={pending}
          onChange={(e) => run(() => setFileKind(id, e.currentTarget.value))}
          className={cn(nativeSelectClass, "w-44")}
        >
          {KINDS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1.5 text-muted-foreground">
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
          <>
            <span className="text-muted-foreground">Remove it?</span>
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
          </>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label="Remove file"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 aria-hidden />
          </Button>
        )}
      </div>
      {note && <p className="text-destructive">{note}</p>}
    </div>
  );
}
