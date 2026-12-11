"use client";

import { useMemo, useState } from "react";
import { whatIfGpa } from "@/features/progress/lib/gpa-insight";
import type { GradeScaleRow } from "@/shared/gpa";
import { InfoTitle } from "@/shared/components/info-button";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";

export interface WhatIfRowCourse {
  id: string;
  code: string;
  color: string;
  credits: number;
  /** Where it is likely to finish (the starting pick), or null with nothing graded. */
  likely: string | null;
  /** Today's grade, shown as a reminder under the letters. */
  percentText: string;
}

const show = (n: number | null) => (n === null ? "—" : n.toFixed(2));

/**
 * "Try different letters": one chip row per course, starting at its likely letter. Tapping a letter updates the
 * semester and cumulative GPA at once. Nothing is saved.
 */
export function LetterWhatIf({
  courses,
  letters,
  rows,
  before,
}: {
  courses: WhatIfRowCourse[];
  /** The letters to offer, best first. */
  letters: string[];
  rows: readonly GradeScaleRow[];
  /** Credits and points before this semester. */
  before: { credits: number; qualityPoints: number };
}) {
  const start = useMemo(() => Object.fromEntries(courses.map((c) => [c.id, c.likely])), [courses]);
  const [picks, setPicks] = useState<Record<string, string | null>>(start);
  const result = whatIfGpa(
    courses.map((c) => ({ credits: c.credits, letter: picks[c.id] ?? null })),
    rows,
    before,
  );
  const base = whatIfGpa(
    courses.map((c) => ({ credits: c.credits, letter: c.likely })),
    rows,
    before,
  );
  const changed = courses.some((c) => picks[c.id] !== c.likely);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <InfoTitle
          className="label-caps"
          label="About trying different letters"
          note="Each course starts at its likely letter. Tap to try another; nothing is saved."
        >
          Try different letters
        </InfoTitle>
        <div className="flex items-end gap-5" aria-live="polite">
          <Figure
            label="Semester"
            value={show(result.semester)}
            delta={changed ? delta(result.semester, base.semester) : null}
          />
          <Figure
            label="Cumulative"
            value={show(result.cumulative)}
            delta={changed ? delta(result.cumulative, base.cumulative) : null}
          />
          <Button type="button" variant="outline" size="sm" disabled={!changed} onClick={() => setPicks(start)}>
            Reset
          </Button>
        </div>
      </div>
      <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {courses.map((c) => (
          <li key={c.id} className="rounded-xl border p-3" style={{ borderTop: `3px solid ${c.color}` }}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate font-medium">{c.code}</span>
              <span className="text-xs text-muted-foreground">{c.credits} cr</span>
            </div>
            <div role="radiogroup" aria-label={`${c.code} letter`} className="mt-2 flex flex-wrap gap-1">
              {(c.likely && !letters.includes(c.likely) ? [...letters, c.likely] : letters).map((l) => (
                <button
                  key={l}
                  type="button"
                  role="radio"
                  aria-checked={picks[c.id] === l}
                  onClick={() => setPicks((p) => ({ ...p, [c.id]: l }))}
                  className={cn(
                    "min-w-9 rounded-md px-1.5 py-1 text-xs tabular-nums transition-colors",
                    picks[c.id] === l
                      ? "bg-foreground font-semibold text-background"
                      : "bg-muted text-muted-foreground hover:text-foreground",
                  )}
                >
                  {l}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Expected {c.likely ?? "—"} · today {c.percentText}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

const delta = (a: number | null, b: number | null) =>
  a === null || b === null || Math.abs(a - b) < 0.005 ? null : a - b;

function Figure({ label, value, delta: d }: { label: string; value: string; delta: number | null }) {
  return (
    <div className="text-right">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="figure text-2xl leading-7">
        {value}
        {d !== null && (
          <span
            className={cn(
              "ml-1 text-xs font-medium",
              d > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-destructive",
            )}
          >
            {d > 0 ? "+" : "−"}
            {Math.abs(d).toFixed(2)}
          </span>
        )}
      </div>
    </div>
  );
}
