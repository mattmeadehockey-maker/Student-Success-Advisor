"use client";

import Link from "next/link";
import { useState } from "react";
import { InfoTitle } from "@/shared/components/info-button";
import { cn } from "@/shared/lib/utils";
import type { GpaRange } from "@/features/progress/lib/gpa-range";

const LOW = 2.5;
const HIGH = 4;
const at = (gpa: number) => `${Math.max(0, Math.min(100, ((gpa - LOW) / (HIGH - LOW)) * 100))}%`;

export interface ScopeData {
  gpa: number | null;
  /** "14 credits · before 3.21" and the like. */
  caption: string;
  range: GpaRange | null;
  /** Honors status for `gpa`: the level reached, the next one and the distance to it. */
  earned: string | null;
  next: { label: string; gap: number } | null;
  note: string;
}

export interface HonorLine {
  label: string;
  minGpa: number;
}

const panel = "rounded-[var(--radius-panel)] border bg-card p-6 shadow-[var(--shadow-box)]";

/** The GPA card: a switch between all semesters and this semester, the figure, its possible range and the honors lines. */
export function GpaCard({
  all,
  term,
  levels,
}: {
  all: ScopeData;
  term: ScopeData | null;
  levels: readonly HonorLine[];
}) {
  const [scope, setScope] = useState<"all" | "term">("all");
  const d = scope === "term" && term ? term : all;
  const range = d.range;

  return (
    <section aria-labelledby="gpa-now" className={panel}>
      {term && (
        <div
          className="mb-4 inline-flex rounded-lg border bg-muted/40 p-0.5 text-sm"
          role="group"
          aria-label="GPA scope"
        >
          {(
            [
              ["all", "All semesters"],
              ["term", "This semester"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={scope === id}
              onClick={() => setScope(id)}
              className={cn(
                "rounded-md px-3 py-1 text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                scope === id && "bg-card font-medium text-foreground shadow-sm",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <InfoTitle id="gpa-now" label="About this GPA" className="label-caps" note={d.note}>
        {scope === "term" && term ? "Semester GPA" : "Cumulative GPA"}
      </InfoTitle>
      <p className="figure mt-1 text-5xl tabular-nums">{d.gpa === null ? "—" : d.gpa.toFixed(2)}</p>
      <p className="mt-1 text-sm text-muted-foreground">{d.caption}</p>
      {range && (
        <p className="mt-1 text-sm">
          <span className="text-muted-foreground">Could finish </span>
          <span className="tabular-nums">
            {range.low.toFixed(2)} – {range.high.toFixed(2)}
          </span>
          <span className="text-muted-foreground"> · likely </span>
          <span className="tabular-nums">{range.likely.toFixed(2)}</span>
        </p>
      )}

      <div className="relative mt-10 h-1.5 rounded-full bg-muted" role="img" aria-label="GPA against the honors lines">
        {range && (
          <>
            <span
              className="absolute inset-y-0 rounded-full bg-primary/25"
              style={{ left: at(range.low), width: `calc(${at(range.high)} - ${at(range.low)})` }}
              title={`Could finish ${range.low.toFixed(2)} to ${range.high.toFixed(2)}`}
            />
            <span
              className="absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary"
              style={{ left: at(range.likely) }}
              title={`Likely ${range.likely.toFixed(2)}`}
            />
          </>
        )}
        {d.gpa !== null && (
          <span
            className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-foreground bg-card"
            style={{ left: at(d.gpa) }}
            title={`Now ${d.gpa.toFixed(2)}`}
          />
        )}
        {levels.map((l) => (
          <span
            key={l.label}
            className="absolute top-1/2 h-4 w-0.5 -translate-y-1/2 bg-primary"
            style={{ left: at(l.minGpa) }}
            title={`${l.label}: ${l.minGpa.toFixed(2)}`}
          >
            <span className="absolute -top-6 left-1/2 -translate-x-1/2 text-[11px] whitespace-nowrap text-muted-foreground">
              {l.minGpa.toFixed(2)}
            </span>
          </span>
        ))}
      </div>
      <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
        <li>
          <span className="mr-1.5 inline-block size-2.5 rounded-full border-2 border-foreground align-middle" />
          Now
        </li>
        {range && (
          <li>
            <span className="mr-1.5 inline-block h-1.5 w-4 rounded-full bg-primary/25 align-middle" />
            Possible range
          </li>
        )}
        {levels.map((l) => (
          <li key={l.label}>
            <span className="mr-1.5 inline-block h-3 w-0.5 bg-primary align-middle" />
            {l.label} {l.minGpa.toFixed(2)}
          </li>
        ))}
      </ul>
      <p className="mt-4 flex flex-wrap items-baseline gap-x-2 text-sm">
        <span>{d.earned ? `${d.earned} level` : "Below the lowest honors line"}</span>
        {d.next && (
          <span className="text-muted-foreground">
            · {d.next.gap.toFixed(2)} to {d.next.label}
          </span>
        )}
        <Link href="/settings/grading" className="text-primary hover:underline">
          Change the lines
        </Link>
      </p>
    </section>
  );
}
