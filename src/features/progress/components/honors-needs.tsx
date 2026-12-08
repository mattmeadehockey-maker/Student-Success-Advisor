"use client";

import { ChevronDown, Minus, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import type { GradeScaleRow, HonorLevel } from "@/shared/gpa";
import { cn } from "@/shared/lib/utils";
import {
  classesFor,
  gradeMixes,
  groupByLevel,
  MAX_MIX_CLASSES,
  sensitivityTable,
} from "@/features/progress/lib/honors-mixes";

export interface NeedRow {
  label: string;
  minGpa: number;
  /** What it takes, in words (worked out on the server). */
  text: string;
}

const letters = (l: string[]) => l.join(" ");

/** Good / medium / bad: the top level is good, the lowest line missed is bad, anything in between is medium. */
type Tone = "good" | "medium" | "bad";
const TONES: Record<Tone, string> = {
  good: "bg-emerald-100 text-emerald-950 dark:bg-emerald-900/50 dark:text-emerald-50",
  medium: "bg-amber-100 text-amber-950 dark:bg-amber-900/50 dark:text-amber-50",
  bad: "bg-red-100 text-red-950 dark:bg-red-900/50 dark:text-red-50",
};

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <div className="inline-flex items-center rounded-md border">
        <button
          type="button"
          aria-label={`Fewer ${label.toLowerCase()}`}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
          className="p-1.5 hover:bg-muted disabled:opacity-40"
        >
          <Minus className="size-3.5" aria-hidden />
        </button>
        <span className="min-w-8 text-center tabular-nums" aria-live="polite">
          {value}
        </span>
        <button
          type="button"
          aria-label={`More ${label.toLowerCase()}`}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
          className="p-1.5 hover:bg-muted disabled:opacity-40"
        >
          <Plus className="size-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}

/**
 * What you still need for each honors level, and the breakdown behind it: the classes you have left (about 4 credits
 * each), every mix of grades they could earn, and which honors level each mix lands you in.
 */
export function HonorsNeeds({
  rows,
  levels,
  base,
  scale,
  gradeLetters,
  creditsLeft,
}: {
  rows: NeedRow[];
  levels: HonorLevel[];
  base: { credits: number; qualityPoints: number };
  scale: GradeScaleRow[];
  /** The grades a remaining class can earn, best first. */
  gradeLetters: string[];
  creditsLeft: number;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [creditsPer, setCreditsPer] = useState(4);
  const [classes, setClasses] = useState(() => Math.min(MAX_MIX_CLASSES, Math.max(1, classesFor(creditsLeft, 4))));

  const mixes = useMemo(
    () => (open ? gradeMixes(base, classes, creditsPer, gradeLetters, scale, levels) : []),
    [open, base, classes, creditsPer, gradeLetters, scale, levels],
  );
  const bands = useMemo(() => groupByLevel(mixes, levels), [mixes, levels]);
  const table = useMemo(
    () => (open ? sensitivityTable(base, classes, creditsPer, gradeLetters, scale, levels) : []),
    [open, base, classes, creditsPer, gradeLetters, scale, levels],
  );
  const ranked = [...levels].sort((a, b) => b.minGpa - a.minGpa);
  const target = rows.find((r) => r.label === open);
  /** Good: reaches the level you opened. Medium: some other honors level. Bad: none. */
  const toneOf = (gpa: number, level: string | null): Tone =>
    target && gpa >= target.minGpa ? "good" : level === null ? "bad" : "medium";
  const top = gradeLetters[0];

  return (
    <div className="mt-4">
      <ul className="divide-y text-sm">
        {rows.map((r) => {
          const isOpen = open === r.label;
          return (
            <li key={r.label}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : r.label)}
                className="flex w-full flex-wrap items-baseline justify-between gap-2 rounded-sm py-2.5 text-left hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="flex items-center gap-1.5">
                  <ChevronDown className={cn("size-4 transition-transform", !isOpen && "-rotate-90")} aria-hidden />
                  {r.label} <span className="text-muted-foreground">(GPA {r.minGpa.toFixed(2)} or higher)</span>
                </span>
                <span className="tabular-nums">{r.text}</span>
              </button>
            </li>
          );
        })}
      </ul>

      {open && (
        <div className="mt-3 space-y-4 rounded-lg border bg-muted/20 p-4">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <Stepper label="Classes" value={classes} min={1} max={MAX_MIX_CLASSES} onChange={setClasses} />
            <Stepper label="Credits each" value={creditsPer} min={1} max={6} onChange={setCreditsPer} />
            <p className="text-xs text-muted-foreground">
              {creditsLeft} credits left after this semester, so about {classesFor(creditsLeft, creditsPer)} classes of{" "}
              {creditsPer}. This semester counts at today&apos;s grades; each class earns {gradeLetters.join(", ")}.
              Anything lower than {gradeLetters.at(-1)} pulls you down further.
            </p>
          </div>

          {table.length === 0 ? (
            <p className="text-sm text-muted-foreground">No table to show for those numbers.</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[20rem] border-separate border-spacing-1 text-center text-sm">
                  <caption className="pb-1 text-left text-xs text-muted-foreground">
                    Your GPA when you finish, for each way the {classes} classes could go. Each cell is your cumulative
                    GPA.
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col" className="p-1 text-left text-xs font-normal text-muted-foreground">
                        Classes with {top}
                      </th>
                      {table[0].cells.map((c) => (
                        <th key={c.rest} scope="col" className="p-1 text-xs font-normal text-muted-foreground">
                          rest earn {c.rest}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {table.map((row) => (
                      <tr key={row.tops}>
                        <th scope="row" className="p-1 text-left text-xs font-normal text-muted-foreground">
                          {row.tops === classes
                            ? `All ${classes}`
                            : row.tops === 0
                              ? "None"
                              : `${row.tops} of ${classes}`}
                        </th>
                        {row.cells.map((c) => (
                          <td
                            key={c.rest}
                            className={cn("rounded-md px-2 py-1.5 tabular-nums", TONES[toneOf(c.gpa, c.level)])}
                          >
                            <span className="block font-medium">{c.gpa.toFixed(2)}</span>
                            <span className="block text-[11px] leading-tight opacity-80">{c.level ?? "No honors"}</span>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Colour key">
                <li className="flex items-center gap-1.5">
                  <span className={cn("size-3 rounded-sm", TONES.good)} aria-hidden />
                  {target?.label ?? "Your level"}
                </li>
                {ranked.length > 1 && (
                  <li className="flex items-center gap-1.5">
                    <span className={cn("size-3 rounded-sm", TONES.medium)} aria-hidden />A lower honors level, not this
                    one
                  </li>
                )}
                <li className="flex items-center gap-1.5">
                  <span className={cn("size-3 rounded-sm", TONES.bad)} aria-hidden />
                  Below the lowest honors line
                </li>
              </ul>

              <ul className="space-y-1 text-xs text-muted-foreground">
                {bands
                  .filter((b) => b.level !== null)
                  .map((b) => (
                    <li key={b.level}>
                      <span className="text-foreground">{b.level}</span> needs at least{" "}
                      <span className="text-foreground tabular-nums">
                        {letters(b.lowest.letters)} ({b.lowest.gpa.toFixed(2)})
                      </span>
                      ; {b.mixes.length} of {mixes.length} possible grade mixes get you there.
                    </li>
                  ))}
              </ul>
              {!bands.some((b) => b.level === ranked[0]?.label) && ranked[0] && (
                <p className="text-sm text-muted-foreground">
                  {ranked[0].label} is out of reach with these classes, even with all {top}&apos;s.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
