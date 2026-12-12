"use client";

import { AlertCircle, CheckCircle2, ChevronDown, Circle, Clock, MinusCircle } from "lucide-react";
import { useState } from "react";
import type { AssignmentRow } from "@/shared/data/courses";
import type { AssignmentStatus } from "@/shared/grades";
import { formatDay, formatTime, ymdInTz } from "@/shared/lib/dates";
import { formatPercent } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";
import { Input } from "@/shared/ui/input";
import { nativeSelectClass } from "@/shared/ui/native-select";

export type RowState = { score: number | null; status: AssignmentStatus };
export type SaveState = "saving" | "saved" | "error";
type Filter = "upcoming" | "graded" | "all";

const STATUSES: { value: AssignmentStatus; label: string }[] = [
  { value: "upcoming", label: "Not handed in" },
  { value: "submitted", label: "Handed in, waiting for a score" },
  { value: "graded", label: "Scored" },
  { value: "missing", label: "Missing" },
  { value: "excused", label: "Excused" },
];

/** Still to come: nothing scored and not missing or excused. */
const isUpcoming = (r: RowState) => r.score === null && (r.status === "upcoming" || r.status === "submitted");

function StatusIcon({ r }: { r: RowState }) {
  const cls = "size-[18px] shrink-0";
  if (r.status === "excused") return <MinusCircle className={cn(cls, "text-muted-foreground")} aria-label="Excused" />;
  if (r.status === "missing") return <AlertCircle className={cn(cls, "text-destructive")} aria-label="Missing" />;
  if (r.score !== null) return <CheckCircle2 className={cn(cls, "text-emerald-600")} aria-label="Scored" />;
  if (r.status === "submitted")
    return <Clock className={cn(cls, "text-amber-600")} aria-label="Handed in, waiting for a score" />;
  return <Circle className={cn(cls, "text-rule-strong")} aria-label="Not handed in" />;
}

/**
 * A course's assignments as one list that fits any screen: filter chips (Upcoming / Graded / All), one row per
 * assignment with its category as a small tag and its status as an icon, and a tap to open the score and status.
 */
export function AssignmentsList({
  assignments,
  rows,
  saveState,
  dropped,
  timeZone,
  onSave,
}: {
  assignments: AssignmentRow[];
  rows: Record<string, RowState>;
  saveState: Record<string, SaveState>;
  dropped: ReadonlySet<string>;
  timeZone: string;
  onSave: (a: AssignmentRow, next: RowState) => void;
}) {
  // An assignment added while the page is open (pasted grades, Add an assignment) has no entry yet: use its own values.
  const rowOf = (a: AssignmentRow): RowState => rows[a.id] ?? { score: a.score, status: a.status };
  const upcomingCount = assignments.filter((a) => isUpcoming(rowOf(a))).length;
  const [filter, setFilter] = useState<Filter>(upcomingCount > 0 ? "upcoming" : "graded");
  const [open, setOpen] = useState<string | null>(null);

  const due = (a: AssignmentRow) => a.dueAt?.getTime() ?? Number.POSITIVE_INFINITY;
  const shown =
    filter === "upcoming"
      ? assignments.filter((a) => isUpcoming(rowOf(a))).sort((a, b) => due(a) - due(b))
      : filter === "graded"
        ? assignments.filter((a) => !isUpcoming(rowOf(a))).sort((a, b) => due(b) - due(a))
        : [...assignments].sort((a, b) => due(a) - due(b));

  const chips: { id: Filter; label: string; count: number }[] = [
    { id: "upcoming", label: "Upcoming", count: upcomingCount },
    { id: "graded", label: "Graded", count: assignments.length - upcomingCount },
    { id: "all", label: "All", count: assignments.length },
  ];

  const dueText = (a: AssignmentRow) =>
    a.dueAt ? `${formatDay(ymdInTz(a.dueAt, timeZone))}, ${formatTime(a.dueAt, timeZone)}` : "No due date";

  return (
    <div>
      <div role="tablist" aria-label="Which assignments" className="flex flex-wrap gap-1.5">
        {chips.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={filter === c.id}
            onClick={() => setFilter(c.id)}
            className={cn(
              "rounded-full border px-3 py-1 text-sm transition-colors",
              filter === c.id
                ? "border-foreground bg-foreground text-background"
                : "bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {c.label} <span className="tabular-nums opacity-70">{c.count}</span>
          </button>
        ))}
      </div>

      <ul className="mt-3 overflow-hidden rounded-[var(--radius-panel)] border bg-card shadow-[var(--shadow-box)]">
        {shown.length === 0 && (
          <li className="px-4 py-6 text-center text-sm text-muted-foreground">
            {filter === "upcoming" ? "Nothing left to hand in." : "Nothing here yet."}
          </li>
        )}
        {shown.map((a) => {
          const r = rowOf(a);
          const pct = r.score !== null && a.pointsPossible > 0 ? (r.score / a.pointsPossible) * 100 : null;
          const isOpen = open === a.id;
          const state = saveState[a.id];
          return (
            <li
              key={a.id}
              className={cn("border-t first:border-t-0", r.status === "excused" && "text-muted-foreground")}
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : a.id)}
                className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-3 text-left hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring"
              >
                <StatusIcon r={r} />
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="truncate font-medium">{a.title}</span>
                    {a.isExtraCredit && (
                      <span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground">Extra credit</span>
                    )}
                    {dropped.has(a.id) && (
                      <span className="rounded-full border px-1.5 text-xs text-muted-foreground">Dropped</span>
                    )}
                  </span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                    <span className="rounded-full bg-muted px-2 py-px">{a.categoryName}</span>
                    <span>Due {dueText(a)}</span>
                  </span>
                </span>
                <span className="flex items-center gap-2 text-right">
                  <span className="tabular-nums">
                    {r.score === null ? (
                      <span className="text-muted-foreground">— / {a.pointsPossible}</span>
                    ) : (
                      <>
                        <span className="font-medium">
                          {r.score}/{a.pointsPossible}
                        </span>
                        <span className="block text-xs text-muted-foreground">{formatPercent(pct, 0)}</span>
                      </>
                    )}
                  </span>
                  <ChevronDown
                    className={cn("size-4 text-muted-foreground transition-transform", isOpen && "rotate-180")}
                    aria-hidden
                  />
                </span>
              </button>
              {isOpen && (
                <div className="flex flex-wrap items-center gap-3 border-t bg-muted/30 px-4 py-3 text-sm">
                  <ScoreInput
                    key={`${a.id}:${r.score}`}
                    value={r.score}
                    max={a.pointsPossible}
                    label={`Score for ${a.title}`}
                    onCommit={(score) => onSave(a, { score, status: r.status })}
                  />
                  <select
                    className={nativeSelectClass}
                    value={r.status}
                    aria-label={`Status for ${a.title}`}
                    onChange={(e) => onSave(a, { score: r.score, status: e.target.value as AssignmentStatus })}
                  >
                    {STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                  <span className="text-xs" aria-live="polite">
                    {state === "saving" && <span className="text-muted-foreground">Saving…</span>}
                    {state === "saved" && <span className="text-emerald-700 dark:text-emerald-400">Saved ✓</span>}
                    {state === "error" && <span className="text-destructive">Not saved</span>}
                  </span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ScoreInput({
  value,
  max,
  label,
  onCommit,
}: {
  value: number | null;
  max: number;
  label: string;
  onCommit: (score: number | null) => void;
}) {
  const [text, setText] = useState(value === null ? "" : String(value));
  const commit = () => {
    const t = text.trim();
    if (t === "") return onCommit(null);
    const n = Number(t);
    if (Number.isFinite(n) && n >= 0) onCommit(n);
    else setText(value === null ? "" : String(value));
  };
  return (
    <label className="flex items-center gap-1.5">
      <span className="text-muted-foreground">Score</span>
      <Input
        className="h-8 w-20 tabular-nums"
        inputMode="decimal"
        value={text}
        placeholder="—"
        aria-label={label}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") {
            setText(value === null ? "" : String(value));
            (e.target as HTMLInputElement).blur();
          }
        }}
      />
      <span className="text-xs text-muted-foreground">/ {max}</span>
    </label>
  );
}
