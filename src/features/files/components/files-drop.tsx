"use client";

import { Check, FileUp, Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { addFile, type AddFileResult } from "@/features/files/actions";
import { FILE_KIND_LABELS } from "@/features/files/classify";
import { cn } from "@/shared/lib/utils";
import { nativeSelectClass } from "@/shared/ui/native-select";

type Row = { key: string; name: string; state: "reading" | "done"; result?: AddFileResult };

const CHOICES = [
  ["auto", "Detect it for me"],
  ["syllabus", "Syllabus"],
  ["transcript", "Transcript"],
  ["policy", "School policy"],
  ["handbook", "Handbook"],
  ["requirements", "Degree requirements"],
  ["other", "Something else"],
] as const;

function doneText(r: AddFileResult): string {
  if (!r.ok) return r.message;
  const how = r.guessed ? "Looks like" : "Added as";
  if (r.kind === "syllabus") {
    const c = r.card;
    if (c.state === "failed") return `${how} a syllabus, but it couldn't be read. Open it below to try again.`;
    return `${how} a syllabus${c.courseCode ? ` for ${c.courseCode}` : ""}. Check it below, then save it.`;
  }
  if (r.kind === "transcript") return `${how} a transcript. Check what was read below, then apply it.`;
  const what = {
    policy: "a school policy",
    handbook: "a handbook",
    requirements: "degree requirements",
    other: "a document",
  }[r.kind];
  if (r.status === "needs_ocr") return `${how} ${what}, but it has no text to read (a scan). See below.`;
  return `${how} ${what}. Your Advisor can use it now.`;
}

/** The drop box: any number of PDFs; each is read one at a time (a syllabus or transcript is a call to the AI, and the site counts them). */
export function FilesDrop() {
  const [rows, setRows] = useState<Row[]>([]);
  const [dragging, setDragging] = useState(false);
  const [choice, setChoice] = useState<string>("auto");
  const input = useRef<HTMLInputElement>(null);

  const take = async (files: File[]) => {
    const pdfs = files.filter((f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"));
    if (pdfs.length === 0) return;
    const stamp = Date.now();
    const added: Row[] = pdfs.map((f, i) => ({ key: `${stamp}-${i}`, name: f.name, state: "reading" }));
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
      setRows((rs) => rs.map((r) => (r.key === added[i].key ? { ...r, state: "done", result } : r)));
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
          "flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-10 text-center text-sm transition-colors focus-within:outline-2 focus-within:outline-ring",
          dragging ? "border-primary bg-primary/5" : "border-primary/30 bg-accent/50 hover:bg-accent",
        )}
      >
        <FileUp className="size-7 text-primary" aria-hidden />
        <span className="text-base font-medium">Drop PDFs here, or click to choose</span>
        <span className="max-w-md text-muted-foreground">
          Syllabi, your transcript, school policies, a handbook, degree or concentration requirements. Several at once
          is fine.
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
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <label htmlFor="file-kind">These are:</label>
        <select
          id="file-kind"
          value={choice}
          onChange={(e) => setChoice(e.currentTarget.value)}
          className={cn(nativeSelectClass, "w-52")}
        >
          {CHOICES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <span>Leave it on detect and we guess from the words in the file.</span>
      </div>
      {rows.length > 0 && (
        <ul className="space-y-2" aria-live="polite">
          {rows.map((r) => (
            <li key={r.key} className="flex items-start gap-2 rounded-xl border bg-card p-3 text-sm">
              {r.state === "reading" ? (
                <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-muted-foreground" aria-hidden />
              ) : r.result?.ok ? (
                <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              ) : (
                <span className="mt-0.5 size-4 shrink-0 text-center font-bold text-destructive" aria-hidden>
                  !
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate font-medium">{r.name}</p>
                <p className={cn("text-muted-foreground", r.result && !r.result.ok && "text-destructive")}>
                  {r.state === "reading" ? "Reading…" : r.result ? doneText(r.result) : ""}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
