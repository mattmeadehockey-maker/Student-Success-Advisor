"use client";

import { AlertCircle, Check, FileUp, Loader2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { addFile, type AddFileResult } from "@/features/files/actions";
import { cn } from "@/shared/lib/utils";
import { nativeSelectClass } from "@/shared/ui/native-select";

type Row = { key: string; name: string; state: "reading" | "done"; result?: AddFileResult };

const CHOICES = [
  ["auto", "Detect it for me"],
  ["syllabus", "Syllabus"],
  ["transcript", "Transcript"],
  ["progress", "Degree progress report"],
  ["policy", "School policy"],
  ["handbook", "Handbook"],
  ["requirements", "Degree requirements"],
  ["other", "Something else"],
] as const;

const WHAT = {
  policy: "a school policy",
  handbook: "a handbook",
  requirements: "degree requirements",
  other: "a document",
};

/** One line about what happened to a file; it is also in the list below, so only problems and next steps need words. */
function doneText(r: AddFileResult): string {
  if (!r.ok) return r.message;
  const how = r.guessed ? "Looks like" : "Added as";
  if (r.kind === "syllabus") {
    if (r.card.state === "failed") return `${how} a syllabus, but it couldn't be read. Open it below to try again.`;
    return `${how} a syllabus${r.card.courseCode ? ` for ${r.card.courseCode}` : ""}. Check it below, then save it.`;
  }
  if (r.kind === "transcript") return `${how} a transcript. Check what was read below, then apply it.`;
  if (r.kind === "progress") return `${how} a degree progress report. See it in Gradebook → Degree.`;
  if (r.status === "needs_ocr") return `${how} ${WHAT[r.kind]}, but it's a scan with no text to read. See below.`;
  return `${how} ${WHAT[r.kind]}. Your Advisor can use it now.`;
}

/** The drop box: any number of PDFs, read one at a time (a syllabus or transcript is a call to the AI, and the site counts them). */
export function FilesDrop() {
  const [rows, setRows] = useState<Row[]>([]);
  const [dragging, setDragging] = useState(false);
  const [choice, setChoice] = useState<string>("auto");
  const input = useRef<HTMLInputElement>(null);
  const timers = useRef<number[]>([]);
  useEffect(() => {
    const t = timers.current;
    return () => t.forEach((id) => window.clearTimeout(id));
  }, []);

  const drop = (key: string) => setRows((rs) => rs.filter((r) => r.key !== key));

  const take = async (files: File[]) => {
    const pdfs = files.filter((f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"));
    const skipped = files.length - pdfs.length;
    const stamp = Date.now();
    const added: Row[] = pdfs.map((f, i) => ({ key: `${stamp}-${i}`, name: f.name, state: "reading" }));
    if (skipped > 0)
      added.push({
        key: `${stamp}-skip`,
        name: `${skipped} file${skipped === 1 ? "" : "s"} skipped`,
        state: "done",
        result: { ok: false, name: "", message: "Only PDFs can be added here." },
      });
    if (added.length === 0) return;
    setRows((rs) => [...added, ...rs].slice(0, 12));
    for (const [i, f] of pdfs.entries()) {
      const fd = new FormData();
      fd.set("file", f);
      fd.set("kind", choice);
      let result: AddFileResult;
      try {
        result = await addFile(fd);
      } catch {
        result = { ok: false, name: f.name, message: "That didn't go through. Try again." };
      }
      const key = added[i].key;
      setRows((rs) => rs.map((r) => (r.key === key ? { ...r, state: "done", result } : r)));
      // A file that went in fine is in the list below now; its line here only confirms it for a moment.
      if (result.ok) timers.current.push(window.setTimeout(() => drop(key), 5000));
    }
  };

  return (
    <section className="space-y-3" aria-label="Add files">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void take([...e.dataTransfer.files]);
        }}
        className={cn(
          "flex cursor-pointer items-center gap-4 rounded-2xl border-2 border-dashed p-5 transition-colors md:p-6",
          "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring",
          dragging
            ? "border-primary bg-primary/10"
            : "border-primary/30 bg-accent/40 hover:border-primary/50 hover:bg-accent/70",
        )}
      >
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary md:size-14">
          <FileUp className="size-6" aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="block text-base font-medium">
            <span className="max-md:hidden">
              {dragging ? "Drop to add them" : "Drop PDFs here, or click to choose"}
            </span>
            <span className="md:hidden">Tap to add PDFs</span>
          </span>
          <span className="mt-0.5 block text-sm text-muted-foreground">
            Syllabi, your transcript, your degree progress report, school policies, degree requirements. Several at once
            is fine.
          </span>
        </span>
        <input
          ref={input}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="sr-only"
          onChange={(e) => {
            void take([...(e.currentTarget.files ?? [])]);
            e.currentTarget.value = "";
          }}
        />
      </label>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <label htmlFor="file-kind" className="font-medium">
          Type
        </label>
        <select
          id="file-kind"
          value={choice}
          onChange={(e) => setChoice(e.currentTarget.value)}
          className={cn(nativeSelectClass, "h-8 w-44 text-sm")}
        >
          {CHOICES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        {choice === "auto" && <span>We guess from the words in each file; you can change it after.</span>}
      </div>
      {rows.length > 0 && (
        <ul className="space-y-1.5" aria-live="polite">
          {rows.map((r) => {
            const bad = r.state === "done" && r.result && !r.result.ok;
            return (
              <li
                key={r.key}
                className={cn(
                  "flex items-start gap-2.5 rounded-xl border px-3 py-2 text-sm",
                  bad ? "border-destructive/30 bg-destructive/5" : "bg-card",
                )}
              >
                {r.state === "reading" ? (
                  <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-muted-foreground" aria-hidden />
                ) : bad ? (
                  <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                ) : (
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{r.name}</p>
                  <p className={cn("text-muted-foreground", bad && "text-destructive")}>
                    {r.state === "reading" ? "Reading…" : r.result ? doneText(r.result) : ""}
                  </p>
                </div>
                {bad && (
                  <button
                    type="button"
                    onClick={() => drop(r.key)}
                    aria-label="Dismiss"
                    className="-m-1 rounded p-1 text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
