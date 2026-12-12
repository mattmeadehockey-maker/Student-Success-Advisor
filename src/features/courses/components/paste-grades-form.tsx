"use client";

import { ClipboardPaste, ImageUp, Loader2 } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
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
 * The paste-or-screenshot panel for one course: copy the course site's Grades page and paste it, or upload a
 * screenshot of it; check what was found; save. Nothing is saved until the student ticks rows and saves.
 * In the setup screens the page must not reload, so they pass `inSetup`.
 */
export function PasteGradesPanel({
  courseId,
  pictures = true,
  inSetup = false,
}: {
  courseId: string;
  /** False when reading pictures isn't switched on; the paste still works. */
  pictures?: boolean;
  inSetup?: boolean;
}) {
  const id = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<PastePreview | null>(null);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [done, setDone] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const reset = () => {
    setText("");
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
      show(await previewPastedGrades(courseId, text));
    });

  const readPicture = (file: File | undefined) => {
    if (!file) return;
    const fd = new FormData();
    fd.set("file", file);
    start(async () => {
      setDone(null);
      setProblem(null);
      show(await previewGradesPicture(courseId, fd));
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

  return (
    <div className="grid gap-3">
      <ol className="list-decimal space-y-0.5 pl-5 text-xs text-muted-foreground">
        <li>Open this course&apos;s Grades page on your course site.</li>
        <li>
          Select everything (Ctrl+A, or Cmd+A on a Mac), copy, and paste below
          {pictures ? ". Or take a screenshot of the scores and upload it." : "."}
        </li>
        <li>Check what we found. Nothing is saved until you say so.</li>
      </ol>
      {done && (
        <p role="status" className="text-sm">
          {done}
        </p>
      )}
      <div className="space-y-1">
        <Label htmlFor={`${id}-paste`} className="text-xs">
          Your copied Grades page
        </Label>
        <textarea
          id={`${id}-paste`}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setPreview(null);
            setProblem(null);
          }}
          rows={5}
          maxLength={200_000}
          spellCheck={false}
          className="border-input bg-background focus-visible:ring-ring/50 w-full rounded-md border px-3 py-2 font-mono text-xs outline-none focus-visible:ring-2"
        />
      </div>
      {problem && (
        <p role="alert" className="text-xs text-destructive">
          {problem}
        </p>
      )}
      {!preview && !pictures && (
        <p className="text-xs text-muted-foreground">
          Uploading a screenshot isn&apos;t switched on for this site yet.
        </p>
      )}
      {!preview && (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" onClick={read} disabled={pending || !text.trim()}>
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {pending ? "Reading…" : "Check what it found"}
          </Button>
          {pictures && (
            <>
              <span className="text-xs text-muted-foreground">or</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => fileInput.current?.click()}
              >
                <ImageUp className="size-4" aria-hidden /> Upload a screenshot
              </Button>
              <input
                ref={fileInput}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                aria-label="Screenshot of your Grades page"
                onChange={(e) => {
                  readPicture(e.currentTarget.files?.[0]);
                  e.currentTarget.value = "";
                }}
              />
            </>
          )}
        </div>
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
            <Button type="button" size="sm" onClick={save} disabled={pending || count === 0}>
              {pending ? "Saving…" : `Save ${count} ${count === 1 ? "row" : "rows"}`}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={reset} disabled={pending}>
              Start over
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** On a course page: a collapsed card above "Add an assignment". */
export function PasteGradesForm({ courseId }: { courseId: string }) {
  return (
    <details className="mt-3 rounded-md border border-dashed">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 text-sm font-medium text-primary">
        <ClipboardPaste className="size-4" aria-hidden /> Paste your grades or upload a screenshot
      </summary>
      <div className="border-t p-3">
        <PasteGradesPanel courseId={courseId} />
      </div>
    </details>
  );
}
