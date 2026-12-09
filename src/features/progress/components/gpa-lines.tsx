"use client";

import { Plus, X } from "lucide-react";
import { useState, useTransition, type FormEvent } from "react";
import { saveHonors } from "@/features/courses/actions";
import type { LineStatus, LineTone } from "@/features/progress/lib/gpa-insight";
import { MAX_HONOR_LEVELS, type GpaLine } from "@/shared/gpa";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

const TONE: Record<LineTone, { label: string; className: string }> = {
  safe: { label: "Safe", className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  close: { label: "Close", className: "bg-amber-500/10 text-amber-700 dark:text-amber-400" },
  reachable: { label: "Reachable", className: "bg-amber-500/10 text-amber-700 dark:text-amber-400" },
  below: { label: "Below", className: "bg-muted text-muted-foreground" },
  out: { label: "Out of reach", className: "bg-muted text-muted-foreground" },
};

export interface ShownLine {
  line: GpaLine;
  status: LineStatus;
}

/**
 * The student's GPA lines (honors levels plus their own: a scholarship minimum, a dean's list), each with how safe it
 * is or what it takes. Lines can be added and removed here; Settings → Grades & GPA has the same list.
 */
export function GpaLines({ shown, all }: { shown: ShownLine[]; all: readonly GpaLine[] }) {
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState("");
  const [minGpa, setMinGpa] = useState("");
  const [scope, setScope] = useState<"cumulative" | "semester">("cumulative");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const save = (next: GpaLine[], after?: () => void) => {
    const fd = new FormData();
    fd.set("honors", JSON.stringify(next));
    setMessage(null);
    start(async () => {
      const r = await saveHonors(null, fd);
      if (!r.ok) setMessage(r.message);
      else after?.();
    });
  };

  const add = (e: FormEvent) => {
    e.preventDefault();
    const gpa = Number(minGpa);
    if (!label.trim() || !Number.isFinite(gpa)) return setMessage("Give the line a name and a GPA.");
    save(
      [
        ...all,
        scope === "semester" ? { label: label.trim(), minGpa: gpa, scope } : { label: label.trim(), minGpa: gpa },
      ],
      () => {
        setAdding(false);
        setLabel("");
        setMinGpa("");
      },
    );
  };

  return (
    <div>
      {shown.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          No lines yet. Add one you care about: a scholarship minimum, the dean&apos;s list, honors.
        </p>
      ) : (
        <ul className="mt-2 divide-y">
          {shown.map(({ line, status }) => (
            <li key={`${line.scope ?? "c"}-${line.label}`} className="group flex items-start gap-3 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-medium">{line.label}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {line.scope === "semester" ? "semester" : "cumulative"} ≥ {line.minGpa.toFixed(2)}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">{status.note}</p>
              </div>
              {status.margin !== null && (
                <span className="pt-0.5 text-xs text-muted-foreground tabular-nums">
                  {status.margin >= 0 ? "+" : "−"}
                  {Math.abs(status.margin).toFixed(2)}
                </span>
              )}
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
                  TONE[status.tone].className,
                )}
              >
                {TONE[status.tone].label}
              </span>
              <button
                type="button"
                aria-label={`Remove ${line.label}`}
                disabled={pending}
                onClick={() => save(all.filter((l) => !(l.label === line.label && l.scope === line.scope)))}
                className="rounded p-0.5 text-muted-foreground opacity-60 hover:bg-muted hover:opacity-100 focus-visible:opacity-100"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      {adding ? (
        <form onSubmit={add} className="mt-3 flex flex-wrap items-center gap-2">
          <Input
            aria-label="Name of the line"
            placeholder="Merit scholarship"
            value={label}
            maxLength={40}
            onChange={(e) => setLabel(e.target.value)}
            className="w-44"
            autoFocus
          />
          <Input
            aria-label="Minimum GPA"
            placeholder="3.30"
            type="number"
            inputMode="decimal"
            min={0}
            max={4.5}
            step={0.01}
            value={minGpa}
            onChange={(e) => setMinGpa(e.target.value)}
            className="w-24"
          />
          <select
            aria-label="Measured against"
            value={scope}
            onChange={(e) => setScope(e.target.value as "cumulative" | "semester")}
            className="h-9 rounded-md border bg-card px-2 text-sm"
          >
            <option value="cumulative">Cumulative GPA</option>
            <option value="semester">Each semester&apos;s GPA</option>
          </select>
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "Saving…" : "Add"}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>
            Cancel
          </Button>
        </form>
      ) : (
        all.length < MAX_HONOR_LEVELS && (
          <Button type="button" variant="ghost" size="sm" className="mt-2 text-primary" onClick={() => setAdding(true)}>
            <Plus aria-hidden /> Add a line
          </Button>
        )
      )}
      {message && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {message}
        </p>
      )}
    </div>
  );
}
