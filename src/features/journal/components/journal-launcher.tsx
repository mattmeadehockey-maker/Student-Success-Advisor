"use client";

import { NotebookPen } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/dialog";
import { EntryForm } from "@/features/journal/components/journal-dialog";
import { JournalList } from "@/features/journal/components/journal-list";
import type { JournalPanelData } from "@/features/journal/data/journal-panel";
import { deleteJournalEntry, getJournalPayoff } from "@/features/journal/lib/actions";
import { cn } from "@/shared/lib/utils";

/** Other parts of the app open the panel with `window.dispatchEvent(new CustomEvent(JOURNAL_OPEN_EVENT, { detail }))`. */
export const JOURNAL_OPEN_EVENT = "journal:open";
export interface JournalOpenDetail {
  /** Start the event on this day ("YYYY-MM-DD"): an upcoming trip from Plan. */
  start?: string;
}

/** The course page the student is on, if any (/courses/<id>), so a note can start tied to it. */
function courseIdFrom(pathname: string | null, courses: JournalPanelData["courses"]): string[] {
  const id = /^\/courses\/([^/]+)/.exec(pathname ?? "")?.[1];
  return id && courses.some((c) => c.id === id) ? [id] : [];
}

/**
 * A small round button in the bottom-right corner of every page. It opens a panel for jotting a note in a few
 * seconds (a tag is enough) and a second view with every entry, where entries can be edited or deleted.
 */
export function JournalLauncher({ courses, currentSemesterId, entries, timeZone }: JournalPanelData) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"add" | "entries">("add");
  const [form, setForm] = useState(0); // bumped to start a fresh form
  const [start, setStart] = useState<string | undefined>();
  const [saved, setSaved] = useState<{ id: string | undefined } | null>(null);
  const [undoError, setUndoError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // What the journal shows so far: read each time the panel opens, so logging gives something back.
  const [payoff, setPayoff] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    let current = true;
    getJournalPayoff().then(
      (text) => current && setPayoff(text),
      () => current && setPayoff(null),
    );
    return () => {
      current = false;
    };
  }, [open, entries.length]);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<JournalOpenDetail | undefined>).detail;
      setStart(detail?.start);
      setSaved(null);
      setView("add");
      setForm((n) => n + 1);
      setOpen(true);
    };
    window.addEventListener(JOURNAL_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(JOURNAL_OPEN_EVENT, onOpen);
  }, []);

  const openPlain = () => {
    setStart(undefined);
    setSaved(null);
    setForm((n) => n + 1);
    setOpen(true);
  };

  const undo = (id: string) => {
    setUndoError(null);
    startTransition(async () => {
      const result = await deleteJournalEntry(id);
      if (result.ok) {
        setSaved(null);
        setForm((n) => n + 1);
      } else setUndoError(result.message);
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={openPlain}
        aria-label="Open your journal"
        title="Journal: note a busy week, a trip, anything that may affect your grades"
        className="fixed right-4 bottom-4 z-40 inline-flex size-12 items-center justify-center rounded-full border bg-primary text-primary-foreground shadow-md transition-transform hover:scale-105 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none max-md:right-3 max-md:bottom-3 max-md:size-11"
      >
        <NotebookPen className="size-5" aria-hidden />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent corner className="p-4">
          <div className="mb-3 flex items-center gap-2">
            <DialogTitle>Journal</DialogTitle>
            <DialogDescription className="sr-only">
              Note something that may affect your grades, or review your entries.
            </DialogDescription>
            <div className="ml-auto flex gap-1 pr-6" role="group" aria-label="Journal view">
              {(["add", "entries"] as const).map((v) => (
                <Button
                  key={v}
                  type="button"
                  size="xs"
                  variant={view === v ? "default" : "ghost"}
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                >
                  {v === "add" ? "Add" : `Entries (${entries.length})`}
                </Button>
              ))}
            </div>
          </div>
          {view === "add" ? (
            saved ? (
              <div className="space-y-3" role="status">
                <p className="text-sm font-medium">Saved to your journal.</p>
                <p className="text-xs text-muted-foreground">
                  It counts in your plan and appears as a marker on the Statistics charts.
                </p>
                {payoff && <p className="text-sm">{payoff} A pattern, not proof of cause.</p>}
                {undoError && (
                  <p role="alert" className="text-sm text-destructive">
                    {undoError}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setSaved(null);
                      setStart(undefined);
                      setForm((n) => n + 1);
                    }}
                  >
                    Add another
                  </Button>
                  {saved.id && (
                    <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => undo(saved.id!)}>
                      {pending ? "Undoing…" : "Undo"}
                    </Button>
                  )}
                  <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
                    Done
                  </Button>
                </div>
              </div>
            ) : (
              <EntryForm
                key={form}
                compact
                entry={null}
                courses={courses}
                currentSemesterId={currentSemesterId}
                timeZone={timeZone}
                defaultCourseIds={courseIdFrom(pathname, courses)}
                defaultStart={start}
                onDone={() => setOpen(false)}
                onSaved={(id) => setSaved({ id })}
              />
            )
          ) : (
            <div className={cn("max-h-[60dvh] overflow-y-auto pr-1")}>
              {payoff && <p className="mb-2 rounded-md bg-muted/40 p-2 text-sm">{payoff}</p>}
              <JournalList
                entries={entries}
                courses={courses}
                currentSemesterId={currentSemesterId}
                timeZone={timeZone}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
