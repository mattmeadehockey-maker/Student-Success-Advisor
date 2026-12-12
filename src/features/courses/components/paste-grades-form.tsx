"use client";

import { Check, ClipboardPaste, ImageUp, Loader2 } from "lucide-react";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { cn } from "@/shared/lib/utils";
import { Button, buttonVariants } from "@/shared/ui/button";
import { Label } from "@/shared/ui/label";
import {
  applyPastedGrades,
  previewPastedGrades,
  readGradesPicture,
  type PastePreview,
} from "@/features/courses/paste-actions";
import { mergePictureTexts, type PlanItem } from "@/features/courses/lib/paste-grades";
import { prepareImage } from "@/features/courses/lib/prepare-image";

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

const MAX_PICTURES = 8;

interface Picture {
  id: number;
  thumb: string;
  name: string;
  status: "reading" | "done" | "failed";
  /** Which part of the wait this picture is in. */
  phase: "uploading" | "reading";
  startedAt: number;
  rows: number;
  dropped: number;
  text: string;
  message: string;
}

/** The three parts of a screenshot read, with the current one marked. `active` 0-2; 3 = all done. */
function Steps({ active }: { active: number }) {
  const steps = ["Uploading", "Reading the rows", "Matching to your course"];
  return (
    <ol className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Progress">
      {steps.map((label, i) => (
        <li
          key={label}
          aria-current={i === active ? "step" : undefined}
          className={cn(
            "flex items-center gap-1.5",
            i < active
              ? "text-emerald-700 dark:text-emerald-400"
              : i === active
                ? "font-medium"
                : "text-muted-foreground",
          )}
        >
          {i < active ? (
            <Check className="size-3.5" aria-hidden />
          ) : i === active ? (
            <Loader2 className="size-3.5 animate-spin text-primary" aria-hidden />
          ) : (
            <span className="size-3.5 rounded-full border" aria-hidden />
          )}
          {label}
        </li>
      ))}
    </ol>
  );
}

/**
 * The grades panel for one course: two big choices, screenshots of the Grades page (dropped, chosen, pasted with Ctrl+V
 * or from the clipboard button) or its copied text. A long page needs several screenshots; their rows are combined and
 * previewed once. Nothing is saved until the student ticks rows and saves. In the setup screens the page must not
 * reload, so they pass `inSetup`.
 */
export function PasteGradesPanel({
  courseId,
  pictures: canRead = true,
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
  const root = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const nextId = useRef(1);
  const [text, setText] = useState("");
  const [showText, setShowText] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [pics, setPics] = useState<Picture[]>([]);
  const [matching, setMatching] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [preview, setPreview] = useState<PastePreview | null>(null);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [done, setDone] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const reading = pics.some((p) => p.status === "reading");
  const busy = pending || reading || matching;
  const good = pics.filter((p) => p.status === "done");
  const goodRows = good.reduce((n, p) => n + p.rows, 0);

  // A running clock so the wait shows it is alive.
  useEffect(() => {
    if (!reading && !matching) return;
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, [reading, matching]);

  // Free the previews when the panel goes away.
  const thumbs = useRef<string[]>([]);
  useEffect(() => {
    const urls = thumbs.current;
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const patch = (pid: number, change: Partial<Picture>) =>
    setPics((all) => all.map((p) => (p.id === pid ? { ...p, ...change } : p)));

  const reset = () => {
    setText("");
    setShowText(false);
    setPics([]);
    setPreview(null);
    setTicked(new Set());
    setProblem(null);
  };

  const show = (result: PastePreview, forText: string) => {
    if (!result.ok) {
      setPreview(null);
      setProblem(result.message);
      return;
    }
    setText(forText);
    setPreview(result);
    setTicked(new Set(result.items.filter((i) => i.defaultOn).map((i) => i.key)));
  };

  const readOne = (pic: Picture, file: File) => {
    chain.current = chain.current.then(async () => {
      patch(pic.id, { status: "reading", phase: "uploading", startedAt: Date.now() });
      const small = await prepareImage(file);
      patch(pic.id, { phase: "reading" });
      const fd = new FormData();
      fd.set("file", small);
      try {
        const r = await readGradesPicture(courseId, fd);
        patch(
          pic.id,
          r.ok
            ? { status: "done", rows: r.rows, dropped: r.dropped, text: r.text }
            : { status: "failed", message: r.message },
        );
      } catch {
        patch(pic.id, { status: "failed", message: "Reading the picture failed. Try again, or paste the text." });
      }
    });
  };

  const addPictures = (files: File[]) => {
    if (!canRead || preview) return;
    setDone(null);
    setProblem(null);
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (!images.length) {
      setProblem("That isn't a picture. Use a PNG, JPG or WebP screenshot.");
      return;
    }
    const room = MAX_PICTURES - pics.length;
    if (room <= 0) {
      setProblem(`That's ${MAX_PICTURES} screenshots, the most for one course. Check what it found first.`);
      return;
    }
    const added = images.slice(0, room).map((file) => {
      const thumb = URL.createObjectURL(file);
      thumbs.current.push(thumb);
      const pic: Picture = {
        id: nextId.current++,
        thumb,
        name: file.name || "Screenshot",
        status: "reading",
        phase: "uploading",
        startedAt: Date.now(),
        rows: 0,
        dropped: 0,
        text: "",
        message: "",
      };
      return { pic, file };
    });
    setPics((all) => [...all, ...added.map((a) => a.pic)]);
    setNow(Date.now());
    added.forEach((a) => readOne(a.pic, a.file));
  };

  // Ctrl+V of a picture anywhere on the page while this panel is showing; pasted text still goes into the text box.
  const addRef = useRef(addPictures);
  useEffect(() => {
    addRef.current = addPictures;
  });
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const el = root.current;
      if (!el || el.offsetParent === null) return; // hidden, e.g. a collapsed card
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "TEXTAREA" || target.tagName === "INPUT")) return;
      const images = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
      if (!images.length) return;
      e.preventDefault();
      addRef.current(images);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, []);

  const pasteFromClipboard = async () => {
    setProblem(null);
    try {
      const items = await navigator.clipboard.read();
      const files: File[] = [];
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith("image/"));
        if (type) files.push(new File([await item.getType(type)], "Screenshot.png", { type }));
      }
      if (!files.length)
        setProblem("There's no picture on your clipboard yet. Take a screenshot first, then try again.");
      else addPictures(files);
    } catch {
      setProblem(
        "Your browser didn't let us look at the clipboard. Press Ctrl+V (Cmd+V on a Mac) on this page instead.",
      );
    }
  };

  const readText = () =>
    start(async () => {
      setDone(null);
      setProblem(null);
      setMatching(true);
      show(await previewPastedGrades(courseId, text), text);
      setMatching(false);
    });

  const checkPictures = () =>
    start(async () => {
      setProblem(null);
      setMatching(true);
      const combined = mergePictureTexts(good.map((p) => p.text));
      show(await previewPastedGrades(courseId, combined), combined);
      setMatching(false);
    });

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
  const seconds = (p: Picture) => Math.max(0, Math.round((now - p.startedAt) / 1000));

  return (
    <div ref={root} className="grid gap-3">
      {done && (
        <p role="status" className="text-sm font-medium">
          {done}
        </p>
      )}

      {!preview && pics.length === 0 && (
        <>
          <p className="text-sm text-muted-foreground">
            Open this course in Canvas (or your course site) and go to Grades. Then pick one:
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label
              onDragOver={(e) => {
                e.preventDefault();
                if (canRead) setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                addPictures([...e.dataTransfer.files]);
              }}
              className={cn(
                "flex min-h-40 flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-5 text-center text-sm",
                !canRead
                  ? "cursor-not-allowed border-muted bg-muted/40 text-muted-foreground"
                  : dragging
                    ? "cursor-pointer border-primary bg-primary/10"
                    : "cursor-pointer border-primary/40 bg-accent/50 hover:bg-accent",
              )}
            >
              <ImageUp className={cn("size-7", canRead && "text-primary")} aria-hidden />
              <span className="flex items-center gap-2 font-medium">
                Upload a screenshot of your grades
                {canRead && (
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                    Easiest
                  </span>
                )}
              </span>
              <span className="text-xs text-muted-foreground">
                {canRead
                  ? "Drop it here, click to choose one, or just press Ctrl+V to paste a picture. PNG, JPG or WebP."
                  : "Screenshots are being switched on. Paste your grades for now."}
              </span>
              <input
                ref={fileInput}
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp"
                disabled={!canRead || busy}
                className="sr-only"
                aria-label="Screenshot of your Grades page"
                onChange={(e) => {
                  addPictures([...(e.currentTarget.files ?? [])]);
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
          {canRead && (
            <div className="space-y-2 rounded-lg bg-muted/50 px-3 py-2.5 text-xs text-muted-foreground">
              <p className="font-medium text-foreground">How to take the screenshot</p>
              <ol className="list-decimal space-y-0.5 pl-4">
                <li>
                  Take a picture of the table of scores: <b>Windows</b> Win+Shift+S, <b>Mac</b> Cmd+Shift+4,{" "}
                  <b>phone</b> your screenshot buttons.
                </li>
                <li>
                  Press <b>Ctrl+V</b> (Cmd+V on a Mac) on this page, drop the file on the box above, or use the button
                  below.
                </li>
                <li>Long page? Scroll, take another, and add it too. We combine them.</li>
              </ol>
              <Button type="button" size="sm" variant="outline" onClick={pasteFromClipboard} disabled={busy}>
                <ClipboardPaste className="size-4" aria-hidden /> Paste from clipboard
              </Button>
            </div>
          )}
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
                <Button type="button" size="sm" onClick={readText} disabled={busy || !text.trim()}>
                  {matching ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                  {matching ? "Reading…" : "Check what it found"}
                </Button>
              </div>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            About a minute per course. You check every score before it counts.
          </p>
        </>
      )}

      {!preview && pics.length > 0 && (
        <div className="space-y-3" aria-live="polite">
          <ul className="space-y-2">
            {pics.map((p) => (
              <li key={p.id} className="flex gap-3 rounded-lg border bg-card p-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.thumb} alt="" className="h-16 w-24 shrink-0 rounded border object-cover object-top" />
                <div className="min-w-0 flex-1 space-y-1.5 text-sm">
                  <p className="truncate font-medium">{p.name}</p>
                  {p.status === "reading" && (
                    <>
                      <Steps active={p.phase === "uploading" ? 0 : 1} />
                      <div className="h-1.5 overflow-hidden rounded-full bg-primary/15" aria-hidden>
                        <div className="h-full w-1/3 animate-pulse rounded-full bg-primary" />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {seconds(p)}s · usually 10 to 30 seconds. Keep this page open.
                      </p>
                    </>
                  )}
                  {p.status === "done" && (
                    <p className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                      <Check className="size-3.5" aria-hidden /> Read {p.rows} row{p.rows === 1 ? "" : "s"}
                      {p.dropped > 0 ? ` (${p.dropped} without points left out)` : ""}
                    </p>
                  )}
                  {p.status === "failed" && <p className="text-xs text-destructive">{p.message}</p>}
                </div>
                {p.status !== "reading" && (
                  <button
                    type="button"
                    className="self-start text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => setPics((all) => all.filter((x) => x.id !== p.id))}
                  >
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ul>
          {matching && (
            <div className="space-y-1.5">
              <Steps active={2} />
              <p className="text-xs text-muted-foreground">Matching rows to your course…</p>
            </div>
          )}
          {!reading && !matching && (
            <div className="space-y-2">
              {good.length > 0 && (
                <p className="text-sm font-medium">
                  {goodRows} row{goodRows === 1 ? "" : "s"} from {good.length} screenshot{good.length === 1 ? "" : "s"}.
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                Is there more of the page? Scroll down in Canvas, take another screenshot, and add it before checking.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" onClick={checkPictures} disabled={busy || good.length === 0}>
                  Check what it found
                </Button>
                <label
                  className={cn(
                    buttonVariants({ size: "sm", variant: "outline" }),
                    pics.length >= MAX_PICTURES && "pointer-events-none opacity-50",
                  )}
                >
                  <ImageUp className="size-4" aria-hidden /> Add another screenshot
                  <input
                    type="file"
                    multiple
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    aria-label="Add another screenshot"
                    onChange={(e) => {
                      addPictures([...(e.currentTarget.files ?? [])]);
                      e.currentTarget.value = "";
                    }}
                  />
                </label>
                <Button type="button" size="sm" variant="outline" onClick={pasteFromClipboard}>
                  <ClipboardPaste className="size-4" aria-hidden /> Paste from clipboard
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={reset}>
                  Start over
                </Button>
              </div>
            </div>
          )}
        </div>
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
