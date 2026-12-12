"use client";

import { ClipboardPaste, ImageUp, Loader2 } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Label } from "@/shared/ui/label";
import {
  applyPastedGrades,
  previewGradesPicture,
  previewPastedGrades,
  type PastePreview,
} from "@/features/courses/paste-actions";
import type { PlanItem } from "@/features/courses/lib/paste-grades";

const fmt = (n: number | null) => (n === null ? "none" : String(Math.round(n * 1000) / 1000));

/** What saving a row does, in a few words. */
function note(i: PlanItem): string {
  switch (i.kind) {
    case "fill":
      return `${fmt(i.score)} / ${fmt(i.points)}`;
    case "change":
      return `${fmt(i.score)} / ${fmt(i.points)} (you have ${fmt(i.oldScore)})`;
    case "same":
      return i.score === null ? "No score yet" : `${fmt(i.score)} / ${fmt(i.points)}, already saved`;
    case "points":
      return `Points differ: your course has ${fmt(i.oldPoints)}, the paste has ${fmt(i.points)}. Fix the points first.`;
    case "excused":
      return "Excused";
    case "new":
      return i.score === null
        ? `Not graded yet, ${fmt(i.points)} points`
        : `${fmt(i.score)} / ${fmt(i.points)}, not in your course yet`;
  }
}

const LABEL: Record<PlanItem["kind"], string> = {
  fill: "New score",
  change: "Different score",
  same: "Same",
  points: "Check points",
  excused: "Excused",
  new: "New assignment",
};

/**
 * The grades panel for one course: two big choices, a screenshot of the Grades page (dropped, chosen, or pasted with
 * Ctrl+V) or its copied text. Either way the rows are shown for the student to check; nothing is saved until they tick
 * rows and save. In the setup screens the page must not reload, so they pass `inSetup`.
 */
export function PasteGradesPanel({
  courseId,
  pictures = true,
  inSetup = false,
  onSaved,
}: {
  courseId: string;
  /** False when reading pictures isn't switched on; the paste still works. */
  pictures?: boolean;
  inSetup?: boolean;
  /** Called after rows were saved, so a parent can move on to the next course. */
  onSaved?: (courseId: string, message: string) => void;
}) {
  const id = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [showText, setShowText] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [reading, setReading] = useState<"text" | "picture" | null>(null);
  const [preview, setPreview] = useState<PastePreview | null>(null);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [done, setDone] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const reset = () => {
    setText("");
    setShowText(false);
    setPreview(null);
    setTicked(new Set());
    setProblem(null);
  };

  const show = (result: PastePreview) => {
    if (!result.ok) {
      setPreview(null);
      setProblem(result.message);
      return;
    }
    if (result.text !== undefined) setText(result.text);
    setPreview(result);
    setTicked(new Set(result.items.filter((i) => i.defaultOn).map((i) => i.key)));
  };

  const read = () =>
    start(async () => {
      setDone(null);
      setProblem(null);
      setReading("text");
      show(await previewPastedGrades(courseId, text));
      setReading(null);
    });

  const readPicture = (file: File | undefined) => {
    if (!file || !pictures) return;
    if (!file.type.startsWith("image/")) {
      setProblem("That isn't a picture. Use a PNG, JPG or WebP screenshot.");
      return;
    }
    const fd = new FormData();
    fd.set("file", file);
    start(async () => {
      setDone(null);
      setProblem(null);
      setReading("picture");
      show(await previewGradesPicture(courseId, fd));
      setReading(null);
    });
  };

  const save = () =>
    start(async () => {
      const result = await applyPastedGrades(courseId, text, [...ticked], inSetup);
      if (!result.ok) {
        setProblem(result.message);
        return;
      }
      reset();
      setDone(result.message);
      onSaved?.(courseId, result.message);
      if (!inSetup) {
        // The course page keeps its own copy of each score while it is open, so open it again on this tab to show
        // the saved ones. The pause lets the message be read first.
        window.setTimeout(() => window.location.replace(`${window.location.pathname}?tab=assignments`), 1200);
      }
    });

  const toggle = (key: string) =>
    setTicked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const changeable = preview?.items.filter((i) => i.kind !== "same" && i.kind !== "points") ?? [];
  const count = changeable.filter((i) => ticked.has(i.key)).length;
  const busy = pending || reading !== null;

  return (
    <div
      className="grid gap-3"
      // Ctrl+V of a picture anywhere in the panel reads it; pasted text still goes into the text box as usual.
      onPaste={(e) => {
        const image = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
        if (image && pictures && !preview) {
          e.preventDefault();
          readPicture(image);
        }
      }}
    >
      {done && (
        <p role="status" className="text-sm font-medium">
          {done}
        </p>
      )}
      {!preview && (
        <>
          <p className="text-sm text-muted-foreground">
            Open this course in Canvas (or your course site) and go to Grades. Then pick one:
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label
              onDragOver={(e) => {
                e.preventDefault();
                if (pictures) setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                readPicture(e.dataTransfer.files[0]);
              }}
              className={cn(
                "flex min-h-40 flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-5 text-center text-sm",
                !pictures
                  ? "cursor-not-allowed border-muted bg-muted/40 text-muted-foreground"
                  : dragging
                    ? "cursor-pointer border-primary bg-primary/10"
                    : "cursor-pointer border-primary/40 bg-accent/50 hover:bg-accent",
              )}
            >
              {reading === "picture" ? (
                <Loader2 className="size-7 animate-spin text-primary" aria-hidden />
              ) : (
                <ImageUp className={cn("size-7", pictures && "text-primary")} aria-hidden />
              )}
              <span className="flex items-center gap-2 font-medium">
                {reading === "picture" ? "Reading your screenshot…" : "Upload a screenshot of your grades"}
                {pictures && reading !== "picture" && (
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                    Easiest
                  </span>
                )}
              </span>
              <span className="text-xs text-muted-foreground">
                {pictures
                  ? "Drop it here, click to choose one, or press Ctrl+V to paste a picture. PNG, JPG or WebP."
                  : "Screenshots are being switched on. Paste your grades for now."}
              </span>
              <input
                ref={fileInput}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={!pictures || busy}
                className="sr-only"
                aria-label="Screenshot of your Grades page"
                onChange={(e) => {
                  readPicture(e.currentTarget.files?.[0]);
                  e.currentTarget.value = "";
                }}
              />
            </label>
            <button
              type="button"
              aria-expanded={showText}
              aria-controls={`${id}-paste-box`}
              onClick={() => setShowText((v) => !v)}
              className={cn(
                "flex min-h-40 flex-col items-center justify-center gap-1.5 rounded-xl border-2 px-4 py-5 text-center text-sm hover:bg-accent",
                showText ? "border-primary bg-accent/50" : "border-border bg-card",
              )}
            >
              <ClipboardPaste className="size-7 text-primary" aria-hidden />
              <span className="font-medium">Paste your grades</span>
              <span className="text-xs text-muted-foreground">
                Select everything on the Grades page (Ctrl+A, or Cmd+A on a Mac), copy it, and paste it here.
              </span>
            </button>
          </div>
          {showText && (
            <div id={`${id}-paste-box`} className="grid gap-2">
              <Label htmlFor={`${id}-paste`} className="text-xs">
                Your copied Grades page
              </Label>
              <textarea
                id={`${id}-paste`}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setProblem(null);
                }}
                rows={5}
                maxLength={200_000}
                spellCheck={false}
                autoFocus
                className="border-input bg-background focus-visible:ring-ring/50 w-full rounded-md border px-3 py-2 font-mono text-xs outline-none focus-visible:ring-2"
              />
              <div>
                <Button type="button" size="sm" onClick={read} disabled={busy || !text.trim()}>
                  {reading === "text" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                  {reading === "text" ? "Reading…" : "Check what it found"}
                </Button>
              </div>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            About a minute per course. You check every score before it counts.
          </p>
        </>
      )}
      {problem && (
        <p role="alert" className="text-xs text-destructive">
          {problem}
        </p>
      )}
      {preview && (
        <div className="space-y-2" aria-live="polite">
          <p className="text-sm font-medium">
            Found {preview.items.length} row{preview.items.length === 1 ? "" : "s"}. Tick the ones to save.
          </p>
          {preview.skipped > 0 && (
            <p className="text-xs text-muted-foreground">
              {preview.skipped} line{preview.skipped === 1 ? "" : "s"} couldn&apos;t be read and{" "}
              {preview.skipped === 1 ? "was" : "were"} left out.
            </p>
          )}
          <ul className="divide-y rounded-md border">
            {preview.items.map((i) => {
              const locked = i.kind === "same" || i.kind === "points";
              return (
                <li key={i.key} className="flex items-start gap-2 px-3 py-2 text-sm">
                  <input
                    id={`${id}-${i.key}`}
                    type="checkbox"
                    className="mt-1 size-4 shrink-0"
                    checked={!locked && ticked.has(i.key)}
                    disabled={locked}
                    onChange={() => toggle(i.key)}
                  />
                  <label htmlFor={`${id}-${i.key}`} className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{i.title}</span>
                    <span className="block text-xs text-muted-foreground">
                      {LABEL[i.kind]}: {note(i)}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" onClick={save} disabled={busy || count === 0}>
              {pending ? "Saving…" : `Save ${count} ${count === 1 ? "row" : "rows"}`}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={reset} disabled={busy}>
              Start over
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** On a course page: a collapsed card above "Add an assignment". */
export function PasteGradesForm({ courseId, defaultOpen = false }: { courseId: string; defaultOpen?: boolean }) {
  return (
    <details className="mt-3 rounded-md border border-dashed" open={defaultOpen || undefined}>
      <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 text-sm font-medium text-primary">
        <ClipboardPaste className="size-4" aria-hidden /> Add your current grades: upload a screenshot or paste
      </summary>
      <div className="border-t p-3">
        <PasteGradesPanel courseId={courseId} />
      </div>
    </details>
  );
}
