"use client";

/**
 * Live grade workbench for one course: summary stats, target calculator,
 * what-if sliders, category breakdown, and the editable assignment table.
 *
 * The grade engine runs here in the browser, so every edit and slider move
 * recomputes instantly. Score/status edits are also saved via server action.
 */

import { useMemo, useState, useTransition } from "react";
import { StandingBadge } from "@/components/grades/standing-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { updateAssignmentGrade } from "@/lib/actions";
import type { AssignmentRow } from "@/lib/data/courses";
import { formatDay, formatTime, ymdInTz } from "@/lib/dates";
import { formatPercent } from "@/lib/format";
import {
  courseStanding,
  currentGrade,
  DEFAULT_GRADE_SCALE,
  itemShareOfFinal,
  minPercentFor,
  projectedFinal,
  remainingItems,
  requiredAverage,
  whatIf,
  type AssignmentStatus,
  type CourseGradeInput,
  type ScoreOverrides,
} from "@/lib/grades";
import { cn } from "@/lib/utils";

const STATUSES: AssignmentStatus[] = ["upcoming", "submitted", "graded", "missing", "excused"];

const selectClass =
  "h-8 rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

interface Props {
  input: CourseGradeInput;
  assignments: AssignmentRow[];
  categories: { id: string; name: string; weight: number; dropLowest: number; notes: string | null }[];
  targetGrade: string;
  timeZone: string;
  canvasCurrentScore: number | null;
}

type RowState = { score: number | null; status: AssignmentStatus };
type SaveState = "saving" | "saved" | "error";

/** Mirrors the server's normalization in updateAssignmentGrade. */
function normalize(score: number | null, status: AssignmentStatus, dueAt: Date | null): AssignmentStatus {
  if (score !== null && (status === "upcoming" || status === "submitted")) return "graded";
  if (score === null && status === "graded") return dueAt && dueAt < new Date() ? "submitted" : "upcoming";
  return status;
}

export function CourseWorkbench({ input, assignments, categories, targetGrade, timeZone, canvasCurrentScore }: Props) {
  const scale = input.scale ?? [...DEFAULT_GRADE_SCALE];
  const [rows, setRows] = useState<Record<string, RowState>>(() =>
    Object.fromEntries(assignments.map((a) => [a.id, { score: a.score, status: a.status }])),
  );
  const [saveState, setSaveState] = useState<Record<string, SaveState>>({});
  const [, startTransition] = useTransition();
  const [target, setTarget] = useState(targetGrade);
  const [whatIfPct, setWhatIfPct] = useState<Record<string, number>>({});

  const live = useMemo<CourseGradeInput>(
    () => ({ ...input, items: input.items.map((i) => (rows[i.id] ? { ...i, ...rows[i.id] } : i)) }),
    [input, rows],
  );
  const current = useMemo(() => currentGrade(live), [live]);
  const projected = useMemo(() => projectedFinal(live), [live]);
  const targetPercent = minPercentFor(target, scale) ?? 93;
  const required = useMemo(() => requiredAverage(live, targetPercent), [live, targetPercent]);
  const standing = courseStanding(current.percent, required);
  const remaining = useMemo(() => remainingItems(live), [live]);

  // Sliders default to your current average: "if you keep doing what you're doing".
  const defaultPct = Math.round(Math.min(100, current.percent ?? 85));
  const pctFor = (id: string) => whatIfPct[id] ?? defaultPct;
  const overrides: ScoreOverrides = Object.fromEntries(remaining.map((i) => [i.id, (pctFor(i.id) / 100) * i.pointsPossible]));
  const whatIfFinal = whatIf(live, overrides).final;

  const byId = new Map(assignments.map((a) => [a.id, a]));
  const dropped = new Set(current.categories.flatMap((c) => c.droppedItemIds));

  const save = (a: AssignmentRow, next: RowState) => {
    const status = normalize(next.score, next.status, a.dueAt);
    const prev = rows[a.id];
    if (prev.score === next.score && prev.status === status) return;
    setRows((r) => ({ ...r, [a.id]: { score: next.score, status } }));
    setSaveState((s) => ({ ...s, [a.id]: "saving" }));
    startTransition(async () => {
      const res = await updateAssignmentGrade({ assignmentId: a.id, score: next.score, status });
      setSaveState((s) => ({ ...s, [a.id]: res.ok ? "saved" : "error" }));
    });
  };

  const setAll = (pct: number) => setWhatIfPct(Object.fromEntries(remaining.map((i) => [i.id, Math.round(pct)])));

  return (
    <div className="space-y-6">
      {/* Summary ---------------------------------------------------------- */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Current grade" value={formatPercent(current.percent)} sub={current.letter ?? "—"}>
          {canvasCurrentScore !== null && (
            <CanvasCheck ours={current.percent} canvas={canvasCurrentScore} />
          )}
        </Stat>
        <Stat label="Projected final" value={formatPercent(projected.percent)} sub="if nothing else is turned in" />
        <Stat label="Target" value={`${target} (${targetPercent}%)`}>
          <StandingBadge standing={standing} className="mt-1" />
        </Stat>
        <Stat
          label="Needed on remaining work"
          value={
            required.status === "locked"
              ? "Locked in"
              : required.requiredPercent === null
                ? "Out of reach"
                : formatPercent(required.requiredPercent)
          }
          sub={`${required.remainingItemIds.length} item${required.remainingItemIds.length === 1 ? "" : "s"} left`}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Target calculator ---------------------------------------------- */}
        <Card>
          <CardHeader>
            <CardTitle>Target calculator</CardTitle>
            <CardDescription>The same score on every remaining item that lands you on your target.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <label className="flex items-center gap-3 text-sm">
              <span className="text-muted-foreground">Target letter</span>
              <select className={selectClass} value={target} onChange={(e) => setTarget(e.target.value)}>
                {scale.map((s) => (
                  <option key={s.letter} value={s.letter}>
                    {s.letter} ({s.minPercent}%+)
                  </option>
                ))}
              </select>
            </label>
            <TargetResult required={required} remainingTitles={required.remainingItemIds.map((id) => byId.get(id)?.title ?? id)} />
            <p className="text-xs text-muted-foreground">
              Range: {formatPercent(required.floorPercent)} if you score 0 on everything left,{" "}
              {formatPercent(required.ceilingPercent)} if you ace it. Changing the target here doesn&apos;t save it; set
              your saved target in Settings.
            </p>
          </CardContent>
        </Card>

        {/* What-if ---------------------------------------------------------- */}
        <Card>
          <CardHeader>
            <CardTitle>What if…</CardTitle>
            <CardDescription>Drag to try scores on remaining work. Starts at your current average.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2">
              <span className="text-sm text-muted-foreground">Final grade with these scores</span>
              <span className="text-xl font-semibold tabular-nums">
                {formatPercent(whatIfFinal.percent)}{" "}
                <span className="text-base font-medium text-muted-foreground">{whatIfFinal.letter}</span>
              </span>
            </div>
            {remaining.length === 0 ? (
              <p className="text-sm text-muted-foreground">No remaining graded work.</p>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => setAll(defaultPct)}>
                    All at current avg
                  </Button>
                  {required.status === "achievable" && required.requiredPercent !== null && (
                    <Button size="sm" variant="outline" onClick={() => setAll(Math.ceil(required.requiredPercent!))}>
                      All at needed ({Math.ceil(required.requiredPercent)}%)
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => setAll(100)}>
                    All 100%
                  </Button>
                </div>
                <ul className="max-h-80 space-y-3 overflow-x-hidden overflow-y-auto px-2 py-1">
                  {remaining.map((item) => {
                    const a = byId.get(item.id)!;
                    const pct = pctFor(item.id);
                    return (
                      <li key={item.id}>
                        <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
                          <span className="truncate">
                            {a.title}{" "}
                            <span className="text-xs text-muted-foreground">
                              · {itemShareOfFinal(live, item.id).toFixed(1)}% of grade
                            </span>
                          </span>
                          <span className="shrink-0 tabular-nums">
                            {pct}%{" "}
                            <span className="text-xs text-muted-foreground">
                              ({((pct / 100) * item.pointsPossible).toFixed(1)}/{item.pointsPossible})
                            </span>
                          </span>
                        </div>
                        <Slider
                          value={[pct]}
                          min={0}
                          max={100}
                          step={1}
                          aria-label={`What-if score for ${a.title}`}
                          onValueChange={(v) =>
                            setWhatIfPct((s) => ({ ...s, [item.id]: Array.isArray(v) ? v[0] : (v as number) }))
                          }
                        />
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Category breakdown ------------------------------------------------ */}
      <Card>
        <CardHeader>
          <CardTitle>Category breakdown</CardTitle>
          <CardDescription>
            {input.mode === "weighted"
              ? "Each category's grade on graded work, and the points it adds to your current grade."
              : "Points-based course: every point counts the same, so categories only group work and apply drop rules."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Category</TableHead>
                <TableHead className="text-right">{input.mode === "weighted" ? "Weight" : "Points so far"}</TableHead>
                <TableHead className="text-right">Current</TableHead>
                <TableHead className="text-right">Adds to current grade</TableHead>
                <TableHead>Rules</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {current.categories.map((c) => {
                const meta = categories.find((m) => m.id === c.categoryId);
                return (
                  <TableRow key={c.categoryId}>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {input.mode === "weighted" ? `${c.weight}%` : `${c.earned.toFixed(1)} / ${c.possible}`}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatPercent(c.percent)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {c.contribution === null ? "—" : `${c.contribution.toFixed(1)} pts`}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {[
                        meta && meta.dropLowest > 0 ? `Drop lowest ${meta.dropLowest}` : null,
                        c.droppedItemIds.length ? `${c.droppedItemIds.length} dropped now` : null,
                        meta?.notes && !/dropped/i.test(meta.notes) ? meta.notes : null,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Assignments ---------------------------------------------------- */}
      <Card>
        <CardHeader>
          <CardTitle>Assignments</CardTitle>
          <CardDescription>Edit a score or status; grades above update immediately and changes save automatically.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Assignment</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Due</TableHead>
                <TableHead>Score</TableHead>
                <TableHead className="text-right">%</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-16" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {assignments.map((a) => {
                const r = rows[a.id];
                const pct = r.score !== null && a.pointsPossible > 0 ? (r.score / a.pointsPossible) * 100 : null;
                return (
                  <TableRow key={a.id} className={cn(r.status === "excused" && "text-muted-foreground")}>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium">{a.title}</span>
                        {a.isExtraCredit && <Badge variant="secondary">Extra credit</Badge>}
                        {dropped.has(a.id) && <Badge variant="outline">Dropped</Badge>}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{a.categoryName}</TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {a.dueAt ? `${formatDay(ymdInTz(a.dueAt, timeZone))} ${formatTime(a.dueAt, timeZone)}` : "—"}
                    </TableCell>
                    <TableCell>
                      <ScoreInput
                        key={`${a.id}:${r.score}`}
                        value={r.score}
                        max={a.pointsPossible}
                        label={`Score for ${a.title}`}
                        onCommit={(score) => save(a, { score, status: r.status })}
                      />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatPercent(pct, 0)}</TableCell>
                    <TableCell>
                      <select
                        className={selectClass}
                        value={r.status}
                        aria-label={`Status for ${a.title}`}
                        onChange={(e) => save(a, { score: r.score, status: e.target.value as AssignmentStatus })}
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </TableCell>
                    <TableCell className="text-xs" aria-live="polite">
                      {saveState[a.id] === "saving" && <span className="text-muted-foreground">Saving…</span>}
                      {saveState[a.id] === "saved" && <span className="text-emerald-700 dark:text-emerald-400">Saved</span>}
                      {saveState[a.id] === "error" && <span className="text-destructive">Not saved</span>}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------

function Stat({ label, value, sub, children }: { label: string; value: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-xl border p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-xl font-semibold tabular-nums">{value}</div>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
      {children}
    </div>
  );
}

function CanvasCheck({ ours, canvas }: { ours: number | null; canvas: number }) {
  const differs = ours !== null && Math.abs(ours - canvas) > 1;
  return (
    <div className={cn("mt-1 text-xs", differs ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground")}>
      Canvas says {canvas.toFixed(1)}%{differs ? " — differs by more than 1 pt" : ""}
    </div>
  );
}

function TargetResult({
  required,
  remainingTitles,
}: {
  required: ReturnType<typeof requiredAverage>;
  remainingTitles: string[];
}) {
  const list = remainingTitles.length > 4 ? `${remainingTitles.slice(0, 4).join(", ")} and ${remainingTitles.length - 4} more` : remainingTitles.join(", ");
  if (required.status === "locked") {
    return (
      <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-300">
        <strong>Locked in.</strong> You reach {required.targetPercent}% even with 0 on everything left.
      </p>
    );
  }
  if (required.status === "impossible") {
    return (
      <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
        <strong>Out of reach.</strong>{" "}
        {required.remainingItemIds.length === 0
          ? "There's no remaining work to change the outcome."
          : `Even 100% on ${list} gets you to ${formatPercent(required.ceilingPercent)}${
              required.requiredPercent !== null ? ` (you'd need ${formatPercent(required.requiredPercent)})` : ""
            }.`}
      </p>
    );
  }
  return (
    <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm">
      Average <strong className="tabular-nums">{formatPercent(required.requiredPercent)}</strong> on {list} to finish at{" "}
      {required.targetPercent}%.
    </p>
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
    <div className="flex items-center gap-1.5">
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
    </div>
  );
}
