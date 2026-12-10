"use client";

import { Loader2, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { nativeSelectClass } from "@/shared/ui/native-select";
import type { ActionResult } from "@/features/courses/actions";
import { autoSyncIfStale, linkCanvasCourse, syncNow } from "@/features/data/canvas/actions";
import { cn } from "@/shared/lib/utils";

function Result({ result }: { result: ActionResult | null }) {
  if (!result) return null;
  return (
    <span
      role="status"
      className={cn("text-xs", result.ok ? "text-emerald-700 dark:text-emerald-400" : "text-destructive")}
    >
      {result.message}
    </span>
  );
}

export function SyncNowButton() {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        onClick={() =>
          startTransition(async () => {
            setResult(null);
            setResult(await syncNow());
          })
        }
        disabled={pending}
      >
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
        {pending ? "Checking…" : "Check for updates"}
      </Button>
      <Result result={result} />
    </div>
  );
}

export interface LinkRowProps {
  canvasCourseId: string;
  /** Saved choice: a local course id, "ignore" or "none". */
  current: string;
  /** Preselected suggestion for an unlinked course. */
  suggestion: string | null;
  localCourses: { id: string; code: string; name: string; takenBy: string | null }[];
}

export function CanvasLinkSelect({ canvasCourseId, current, suggestion, localCourses }: LinkRowProps) {
  const initial = current === "none" && suggestion ? suggestion : current;
  const [value, setValue] = useState(initial);
  // When the saved link changes (after Save, or "new" became a real course), follow it.
  const [savedCurrent, setSavedCurrent] = useState(current);
  if (current !== savedCurrent) {
    setSavedCurrent(current);
    setValue(current);
  }
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  const dirty = value !== current;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        aria-label="Link to"
        className={cn(nativeSelectClass, "w-60")}
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setResult(null);
        }}
        disabled={pending}
      >
        <option value="none">Not linked</option>
        <optgroup label="Link to my course">
          {localCourses.map((c) => (
            <option key={c.id} value={c.id} disabled={!!c.takenBy && c.takenBy !== canvasCourseId}>
              {c.code} · {c.name}
              {c.takenBy && c.takenBy !== canvasCourseId ? " (linked)" : ""}
            </option>
          ))}
        </optgroup>
        <option value="new">Create a new course from Canvas</option>
        <option value="ignore">Ignore this Canvas course</option>
      </select>
      {dirty && (
        <Button
          size="sm"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const r = await linkCanvasCourse(canvasCourseId, value);
              setResult(r);
            })
          }
        >
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          {pending ? "Saving…" : value === "new" ? "Create & sync" : "Save"}
        </Button>
      )}
      {dirty && current === "none" && value === suggestion && !result && (
        <span className="text-xs text-muted-foreground">Suggested match by course code</span>
      )}
      <Result result={result} />
    </div>
  );
}

/** Mounted once in the app shell: syncs in the background when data is stale. */
export function AutoSync() {
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    autoSyncIfStale().catch(() => {
      // Errors are recorded server-side and shown in Settings.
    });
  }, []);
  return null;
}
