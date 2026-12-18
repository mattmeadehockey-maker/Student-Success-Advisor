"use client";

/**
 * The course page's "What if" tab: a sandbox where any score, graded or not, can be changed to see what it does to the
 * grade. Nothing here is ever saved to the real grades; the pretend scores live in this page's state and in the address
 * (?tab=whatif&s=...), so a reload keeps them and a link shares them.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { noteFeatureUse } from "@/shared/usage/actions";
import { GradeLetter } from "@/shared/components/grade-letter";
import {
  compareScenario,
  editableItems,
  encodeScenario,
  gpaDelta,
  neededForGoal,
  presetEdits,
  PRESETS,
  type ScenarioEdits,
} from "@/features/courses/lib/what-if";
import { currentGrade, minPercentFor, remainingItems } from "@/shared/grades";
import type { CourseGradeInput } from "@/shared/grades";
import { ceilHundredth, formatPercent } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { nativeSelectClass } from "@/shared/ui/native-select";

const pretendPanel =
  "rounded-[var(--radius-panel)] border border-primary/30 bg-primary/5 p-5 shadow-[var(--shadow-box)]";
const plain = "rounded-[var(--radius-panel)] border bg-card p-5 shadow-[var(--shadow-box)]";
const fix = (n: number) => (Math.round(n * 10) / 10).toString();

export interface WhatIfItemInfo {
  id: string;
  title: string;
  categoryName: string;
  /** Soonest due first sorts by this; null when there is no due date. */
  dueAt: number | null;
}

export function WhatIfTab({
  live,
  info,
  edits,
  setEdits,
  gpaPoints,
}: {
  /** The real grades as they stand now. Never changed by this tab. */
  live: CourseGradeInput;
  info: ReadonlyMap<string, WhatIfItemInfo>;
  edits: ScenarioEdits;
  setEdits: (next: ScenarioEdits) => void;
  /** GPA points per letter, to show what a letter change is worth; empty when unknown. */
  gpaPoints: Record<string, number>;
}) {
  const scale = live.scale ?? [];
  const items = useMemo(() => editableItems(live), [live]);
  const open = useMemo(() => remainingItems(live), [live]);
  const real = useMemo(() => currentGrade(live), [live]);
  const compare = useMemo(() => compareScenario(live, edits), [live, edits]);
  const changed = Object.keys(edits).length > 0;
  // The first time a score is moved on this tab counts as one use of the what-if.
  const counted = useRef(false);
  useEffect(() => {
    if (changed && !counted.current) {
      counted.current = true;
      void noteFeatureUse("what-if");
    }
  }, [changed]);
  const dueOrder = useMemo(
    () =>
      [...open]
        .sort((a, b) => (info.get(a.id)?.dueAt ?? Infinity) - (info.get(b.id)?.dueAt ?? Infinity))
        .map((i) => i.id),
    [open, info],
  );

  // Keep the address in step so a reload (or a shared link) brings the same scenario back.
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("tab", "whatif");
    const text = encodeScenario(edits);
    if (text) url.searchParams.set("s", text);
    else url.searchParams.delete("s");
    window.history.replaceState(null, "", url);
  }, [edits]);
  useEffect(
    () => () => {
      const url = new URL(window.location.href);
      url.searchParams.delete("tab");
      url.searchParams.delete("s");
      window.history.replaceState(null, "", url);
    },
    [],
  );

  const setOne = (id: string, text: string) => {
    const next = { ...edits };
    const n = Number(text);
    if (text.trim() === "" || !Number.isFinite(n)) delete next[id];
    else next[id] = Math.min(200, Math.max(0, n));
    setEdits(next);
  };

  // "What do I need on ...": one open item, one letter.
  const [needId, setNeedId] = useState<string>(() => dueOrder.at(-1) ?? "");
  const letters = scale.map((s) => s.letter);
  const [needLetter, setNeedLetter] = useState<string>(() => letters[0] ?? "");
  const goalPercent = needLetter ? minPercentFor(needLetter, scale) : null;
  const need =
    needId && goalPercent !== null && open.some((i) => i.id === needId)
      ? neededForGoal(live, needId, goalPercent, edits, real.percent)
      : null;
  const needTitle = info.get(needId)?.title ?? "that item";

  const letterChange = compare.before.letter !== compare.after.letter;
  const gpa = gpaDelta(compare.before.letter, compare.after.letter, gpaPoints);
  const signed = (n: number, digits: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(digits)}`;

  return (
    <div className="flex max-w-4xl flex-col gap-4">
      <section className={pretendPanel} aria-label="What if">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="label-caps">What if</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Pretend scores. Change anything, graded or not, and see what it does. Nothing here changes your real
              grades.
            </p>
          </div>
          <Button variant="outline" size="sm" disabled={!changed} onClick={() => setEdits({})}>
            Reset to real grades
          </Button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-4" aria-live="polite">
          <div>
            <p className="label-caps">Real grade</p>
            <p className="mt-1 flex items-baseline gap-2">
              <span className="figure text-3xl tabular-nums">{formatPercent(compare.before.percent)}</span>
              <GradeLetter grade={compare.before.letter} />
            </p>
          </div>
          <div>
            <p className="label-caps">What if grade</p>
            <p className="mt-1 flex items-baseline gap-2">
              <span className="figure text-3xl tabular-nums">{formatPercent(compare.after.percent)}</span>
              <GradeLetter grade={compare.after.letter} />
            </p>
          </div>
        </div>
        <p className="mt-2 text-sm text-muted-foreground" data-testid="whatif-change">
          {!changed
            ? "Change a score below to see the difference."
            : compare.percentChange === null
              ? "Not enough graded work to compare yet."
              : `${signed(compare.percentChange, 2)} percentage points${
                  letterChange ? `, ${compare.before.letter} to ${compare.after.letter}` : ", same letter"
                }${gpa !== null && gpa !== 0 ? `. That is ${signed(gpa, 2)} GPA points for this course.` : "."}`}
        </p>

        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Quick presets">
          {PRESETS.map((p) => (
            <Button
              key={p.id}
              variant="outline"
              size="sm"
              disabled={open.length === 0}
              onClick={() => setEdits({ ...edits, ...presetEdits(live, p.id, real.percent, dueOrder) })}
            >
              {p.label}
            </Button>
          ))}
        </div>
        {open.length === 0 && (
          <p className="mt-2 text-xs text-muted-foreground">Nothing is left to come in this course.</p>
        )}
      </section>

      {open.length > 0 && letters.length > 0 && (
        <section className={plain} aria-label="What do I need">
          <h2 className="label-caps">What do I need on…</h2>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <select
              aria-label="Item"
              className={cn(nativeSelectClass, "max-w-[16rem]")}
              value={needId}
              onChange={(e) => setNeedId(e.target.value)}
            >
              {dueOrder.map((id) => (
                <option key={id} value={id}>
                  {info.get(id)?.title ?? "Item"}
                </option>
              ))}
            </select>
            <span className="text-muted-foreground">to reach</span>
            <select
              aria-label="Letter"
              className={cn(nativeSelectClass, "w-24")}
              value={needLetter}
              onChange={(e) => setNeedLetter(e.target.value)}
            >
              {letters.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          {need && (
            <p className="mt-3 text-sm" role="status" data-testid="whatif-need">
              {need.status === "locked" && (
                <>
                  You already have at least {needLetter}, even with 0% on {needTitle}.
                </>
              )}
              {need.status === "needed" && (
                <>
                  You need <b className="tabular-nums">{ceilHundredth(need.percent).toFixed(2)}%</b> on {needTitle} to
                  reach {needLetter}.
                </>
              )}
              {need.status === "impossible" && (
                <>
                  {needLetter} can&apos;t be reached from here, even with 100% on {needTitle}. The best you could get is{" "}
                  {formatPercent(need.bestPercent)}
                  {need.bestLetter ? <> ({need.bestLetter})</> : null}.
                </>
              )}
              <span className="mt-1 block text-xs text-muted-foreground">
                Everything else still to come is held at the pretend score above, or at your usual.
              </span>
            </p>
          )}
        </section>
      )}

      <section className={plain} aria-label="Scores">
        <h2 className="label-caps">Change a score</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Type a percent to try. Leave a box empty to use the real score. Changed rows show the real score crossed out.
        </p>
        {items.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No scores to change yet.</p>
        ) : (
          <ul className="mt-3 divide-y">
            {items.map((i) => {
              const meta = info.get(i.id);
              const graded = i.score !== null && i.score !== undefined;
              const realPct = graded ? (i.score! / i.pointsPossible) * 100 : null;
              const edited = edits[i.id];
              return (
                <li key={i.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{meta?.title ?? "Item"}</p>
                    <p className="text-xs text-muted-foreground">
                      {meta?.categoryName ?? "Uncategorized"} · {fix(i.pointsPossible)} pts ·{" "}
                      {graded ? (
                        <span className={edited !== undefined ? "line-through" : undefined}>
                          real {realPct!.toFixed(2)}%
                        </span>
                      ) : (
                        "not graded yet"
                      )}
                    </p>
                  </div>
                  <label className="flex items-center gap-1.5">
                    <span className="sr-only">What if percent for {meta?.title ?? "item"}</span>
                    <Input
                      className="h-8 w-20 tabular-nums"
                      inputMode="decimal"
                      placeholder={graded ? realPct!.toFixed(2) : "—"}
                      value={edited === undefined ? "" : fix(edited)}
                      onChange={(e) => setOne(i.id, e.target.value)}
                    />
                    <span className="text-muted-foreground">%</span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
