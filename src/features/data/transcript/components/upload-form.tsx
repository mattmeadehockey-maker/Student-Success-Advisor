"use client";

import { FileText, Loader2, UploadCloud } from "lucide-react";
import { startTransition, useActionState, useId, useRef, useState, type DragEvent, type FormEvent } from "react";
import { Button } from "@/shared/ui/button";
import { startManualTranscript, uploadTranscript } from "@/features/data/transcript/actions";
import { cn } from "@/shared/lib/utils";

const looksLikePdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);

/** Drop a transcript PDF on the box (or click it to browse) and send it to be read, or start an empty one by hand. */
export function TranscriptUploadForm({ disabled }: { disabled: boolean }) {
  const fileFieldId = useId();
  const [state, action, pending] = useActionState(uploadTranscript, null);
  const [manualError, setManualError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [notPdf, setNotPdf] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const locked = pending || disabled;

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };

  const take = (file: File | undefined) => {
    if (!file || !inputRef.current) return;
    if (!looksLikePdf(file)) {
      setNotPdf(true);
      return;
    }
    setNotPdf(false);
    const files = new DataTransfer();
    files.items.add(file);
    inputRef.current.files = files.files;
    setFileName(file.name);
  };

  const onDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragging(false);
    if (!locked) take(e.dataTransfer.files[0]);
  };

  return (
    <div className="space-y-3">
      <form action={action} onSubmit={onSubmit} className="space-y-2.5" aria-busy={pending}>
        <label
          htmlFor={fileFieldId}
          onDragOver={(e) => {
            e.preventDefault();
            if (!locked) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            "flex cursor-pointer items-center justify-center gap-3 rounded-lg border border-dashed px-4 py-4 text-sm transition-colors",
            "hover:bg-muted/40 focus-within:outline-2 focus-within:outline-ring",
            dragging && "border-primary bg-primary/5",
            locked && "pointer-events-none opacity-60",
          )}
        >
          {fileName ? (
            <FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          ) : (
            <UploadCloud className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          )}
          <span className={cn("min-w-0 truncate", !fileName && "text-muted-foreground")}>
            {fileName ?? (dragging ? "Drop it here" : "Drag your transcript PDF here, or click to choose one")}
          </span>
        </label>
        <input
          ref={inputRef}
          id={fileFieldId}
          name="file"
          type="file"
          accept="application/pdf,.pdf"
          required
          disabled={locked}
          className="sr-only"
          onChange={(e) => {
            setNotPdf(false);
            setFileName(e.target.files?.[0]?.name ?? null);
          }}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="sm" disabled={locked || !fileName}>
            {pending && <Loader2 className="animate-spin" aria-hidden />}
            {pending ? "Reading transcript…" : "Upload and read"}
          </Button>
          {pending && (
            <span role="status" className="text-xs text-muted-foreground">
              Claude is reading it. This usually takes under a minute.
            </span>
          )}
          {!pending && notPdf && (
            <span role="alert" className="text-xs text-destructive">
              That isn&apos;t a PDF (up to 10 MB).
            </span>
          )}
          {!pending && !notPdf && state && !state.ok && (
            <span role="alert" className="text-xs text-destructive">
              {state.message}
            </span>
          )}
        </div>
      </form>
      <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
        <span>No Gemini key, or it can&apos;t read yours?</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const r = await startManualTranscript();
              if (r && !r.ok) setManualError(r.message);
            })
          }
        >
          Enter it by hand
        </Button>
        {manualError && (
          <span role="alert" className="text-xs text-destructive">
            {manualError}
          </span>
        )}
      </div>
    </div>
  );
}
