"use client";

/**
 * Live grade workbench for one course, in three tabs: Summary & plan (where you
 * stand, and the scores you can still change), Grade breakdown (the syllabus's
 * categories and how far along each is), and Assignments.
 *
 * The grade engine runs here in the browser, so every edit and slider move
 * recomputes instantly. Score/status edits are also saved via server action.
 */

import { useMemo, useState, useTransition } from "react";
import { buildWhatIf, neededOn } from "@/features/courses/lib/what-if";
import { GradeChart } from "@/features/courses/components/grade-chart";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Input } from "@/shared/ui/input";
import { AddAssignmentForm } from "./add-assignment-form";
import { nativeSelectClass } from "@/shared/ui/native-select";
import { ScrollArea } from "@/shared/ui/scroll-area";
import { Slider } from "@/shared/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { updateAssignmentGrade } from "@/features/courses/actions";
import type { AssignmentRow, ChartPoint } from "@/shared/data/courses";
import { formatDay, formatTime, ymdInTz } from "@/shared/lib/dates";
import { formatPercent } from "@/shared/lib/format";
import {
  computeGrade,
  currentGrade,
  dropNotes,
  highestReachable,
  levers,
  PASS_TARGET,
  UNCATEGORIZED_ID,
  isPassTarget,
  targetPercentFor,
  paceProjection,
  pathSummary,
  realisticPlan,
  remainingItems,
  requiredAverage,
  whatIf,
  type AssignmentStatus,
  type CourseGradeInput,
  type PathTone,
  type ScoreOverrides,
} from "@/shared/grades";
import { cn } from "@/shared/lib/utils";
import { DEFAULT_GRADE_SCALE } from "@/shared/config";

const STATUSES: AssignmentStatus[] = ["upcoming", "submitted", "graded", "missing", "excused"];

const selectClass = nativeSelectClass;

const COURSE_MENU = [
  { value: "plan", label: "Outlook" },
  { value: "breakdown", label: "Breakdown" },
  { value: "assignments", label: "Assignments" },
] as const;

interface Props {
  courseId: string;
  input: CourseGradeInput;
  assignments: AssignmentRow[];
  categories: {
    id: string;
    name: string;
    weight: number;
    dropLowest: number;
    notes: string | null;
  }[];
  targetGrade: string;
  /** The student's own passing line for a Pass / Fail target, or null for the scale's lowest passing letter. */
  passingPercent: number | null;
  timeZone: string;
  canvasCurrentScore: number | null;
  /** Grade over time and the course color, for the path chart. */
  history: ChartPoint[];
  color: string;
  /** Which view opens first: "plan", "breakdown" or "assignments"; anything else opens "plan". */
  initialTab?: string;
}

type RowState = { score: number | null; status: AssignmentStatus };
type SaveState = "saving" | "saved" | "error";

const TONE_BORDER: Record<PathTone, string> = {
  good: "border-emerald-600",
  watch: "border-amber-600",
  risk: "border-destructive",
  neutral: "border-rule-strong",
};

/** Mirrors the server's normalization in updateAssignmentGrade. */
function normalize(score: number | null, status: AssignmentStatus, dueAt: Date | null): AssignmentStatus {
  if (score !== null && (status === "upcoming" || status === "submitted")) return "graded";
  if (score === null && status === "graded") return dueAt && dueAt < new Date() ? "submitted" : "upcoming";
  return status;
}

export function CourseWorkbench({
  courseId,
  input,
  assignments,
  categories,
  targetGrade,
  passingPercent,
  timeZone,
  canvasCurrentScore,
  history,
  color,
  initialTab,
}: Props) {
  const scale = input.scale ?? [...DEFAULT_GRADE_SCALE];
  const [rows, setRows] = useState<Record<string, RowState>>(() =>
    Object.fromEntries(assignments.map((a) => [a.id, { score: a.score, status: a.status }])),
  );
  const [saveState, setSaveState] = useState<Record<string, SaveState>>({});
  const [, startTransition] = useTransition();
  const [target, setTarget] = useState(targetGrade);
  // Slider values the student has set by hand; everything else follows the plan.
  const [whatIfPct, setWhatIfPct] = useState<Record<string, number>>({});

  const live = useMemo<CourseGradeInput>(
    () => ({
      ...input,
      items: input.items.map((i) => (rows[i.id] ? { ...i, ...rows[i.id] } : i)),
    }),
    [input, rows],
  );
  const current = useMemo(() => currentGrade(live), [live]);
  const targetPercent = targetPercentFor(target, scale, passingPercent);
  // "Path to A" / "Path to passing".
  const goal = isPassTarget(target) ? "passing" : target;
  const required = useMemo(() => requiredAverage(live, targetPercent), [live, targetPercent]);
  const remaining = useMemo(() => remainingItems(live), [live]);
  const pace = useMemo(() => paceProjection(live), [live]);
  const plan = useMemo(() => realisticPlan(live, targetPercent), [live, targetPercent]);
  const reachable = useMemo(() => highestReachable(live), [live]);
  const leverList = useMemo(() => levers(live), [live]);
  const drops = useMemo(() => dropNotes(live), [live]);
  const summary = pathSummary({
    currentPercent: current.percent,
    currentLetter: current.letter,
    targetLetter: target,
    required,
    pace,
    plan,
    reachable,
  });

  const byId = new Map(assignments.map((a) => [a.id, a]));
  // A weighted category with nothing entered yet stands in as one item; it has no assignment to name it.
  const itemTitle = (itemId: string) => {
    const assignment = byId.get(itemId);
    if (assignment) return assignment.title;
    const categoryId = input.items.find((i) => i.id === itemId)?.categoryId;
    return `${categories.find((c) => c.id === categoryId)?.name ?? "Category"} (nothing entered yet)`;
  };
  const dropped = new Set(current.categories.flatMap((c) => c.droppedItemIds));
  // Weighted courses: a group with no weight and nothing counted (an emptied Canvas group) is just noise.
  const shownCategories =
    input.mode === "weighted"
      ? current.categories.filter((c) => c.weight > 0 || c.possible > 0 || c.earned > 0)
      : current.categories;

  // Sliders start at the student's usual score on that kind of work (their average there, else the course grade).
  const defaultPct = Math.round(Math.min(100, current.percent ?? 85));
  const usualModel = useMemo(() => buildWhatIf(live, current.percent), [live, current.percent]);
  const usualById = new Map(usualModel.rows.map((r) => [r.id, r]));
  const usualPct = (id: string): number => Math.round(Math.min(100, usualById.get(id)?.usualPercent ?? defaultPct));
  const pctFor = (id: string) => whatIfPct[id] ?? usualPct(id);
  const overrides: ScoreOverrides = Object.fromEntries(
    remaining.map((i) => [i.id, (pctFor(i.id) / 100) * i.pointsPossible]),
  );
  const whatIfFinal = whatIf(live, overrides).final;
  // What each item needs to reach the target if every other one scores what its slider says.
  const sliderScores = Object.fromEntries(remaining.map((i) => [i.id, pctFor(i.id)]));
  const neededById = Object.fromEntries(
    remaining.map((i) => [i.id, neededOn(live, i.id, sliderScores, targetPercent)]),
  );

  const save = (a: AssignmentRow, next: RowState) => {
    const status = normalize(next.score, next.status, a.dueAt);
    const prev = rows[a.id];
    if (prev.score === next.score && prev.status === status) return;
    setRows((r) => ({ ...r, [a.id]: { score: next.score, status } }));
    setSaveState((s) => ({ ...s, [a.id]: "saving" }));
    startTransition(async () => {
      const res = await updateAssignmentGrade({
        assignmentId: a.id,
        score: next.score,
        status,
      });
      setSaveState((s) => ({ ...s, [a.id]: res.ok ? "saved" : "error" }));
    });
  };

  const setAll = (pct: (id: string) => number) =>
    setWhatIfPct(Object.fromEntries(remaining.map((i) => [i.id, Math.round(pct(i.id))])));

  // Path chart: from today to the last remaining due date.
  const planFinal =
    required.status !== "locked" && plan.status !== "on-pace" && Object.keys(plan.percentByItem).length > 0
      ? computeGrade(
          live,
          "zero",
          Object.fromEntries(remaining.map((i) => [i.id, ((plan.percentByItem[i.id] ?? 0) / 100) * i.pointsPossible])),
        ).percent
      : null;
  const lastDue = remaining.reduce((t, i) => Math.max(t, byId.get(i.id)?.dueAt?.getTime() ?? 0), 0);
  const forecast = lastDue > 0 ? { endT: lastDue, plan: planFinal, pace: pace.percent } : undefined;

  const [tab, setTab] = useState<string>(COURSE_MENU.some((m) => m.value === initialTab) ? initialTab! : "plan");

  // Only what is still to come can change the grade, so the plan lists exactly that, biggest effect first.
  const shareOf = (itemId: string) => leverList.find((l) => l.itemId === itemId)?.shareOfFinal ?? 0;
  const upcoming = [...remaining].sort((a, b) => shareOf(b.id) - shareOf(a.id));
  const upcomingNote = (itemId: string): string => {
    const a = byId.get(itemId);
    if (!a) return "no work entered yet";
    if (rows[itemId]?.status === "submitted") return "submitted, waiting for a score";
    return a.dueAt ? `due ${formatDay(ymdInTz(a.dueAt, timeZone))}` : "no due date";
  };

  // How far along each category is: how many of its assignments have a grade.
  const progressOf = (categoryId: string) => {
    const mine = assignments.filter(
      (a) => (a.categoryId ?? UNCATEGORIZED_ID) === categoryId && !a.isExtraCredit && rows[a.id]?.status !== "excused",
    );
    const graded = mine.filter((a) => rows[a.id]?.status === "graded" && rows[a.id]?.score !== null).length;
    return { graded, total: mine.length };
  };

  return (
    <div className="flex flex-1 flex-col gap-3">
      {/* The course menu runs down the left; the chosen page is on the right. */}
      <Tabs
        value={tab}
        onValueChange={(v) => setTab(String(v))}
        orientation="vertical"
        className="min-h-0 flex-1 gap-6 max-md:flex-col max-md:gap-3"
      >
        <TabsList
          aria-label="Course menu"
          className="w-44 shrink-0 items-stretch justify-start gap-0.5 border-r p-0 pr-3 max-md:w-full max-md:border-r-0 max-md:pr-0"
        >
          {COURSE_MENU.map(({ value, label }) => (
            <TabsTrigger
              key={value}
              value={value}
              className="h-auto flex-none justify-start rounded-sm px-2 py-1.5 text-sm font-normal text-primary hover:bg-accent hover:text-primary data-active:font-bold data-active:text-foreground data-active:hover:text-foreground group-data-[variant=line]/tabs-list:data-active:after:opacity-0"
            >
              {value === "assignments" ? `${label} (${assignments.length})` : label}
            </TabsTrigger>
          ))}
        </TabsList>

        {/* Summary & plan: where you stand, then what you can still change ------- */}
        <TabsContent value="plan" className="flex flex-col gap-3">
          <div className={cn("shrink-0 border-l-2 pl-3", TONE_BORDER[summary.tone])}>
            <p className="font-heading text-[17px] leading-snug font-semibold" title={summary.detail ?? undefined}>
              {summary.headline}
            </p>
            {summary.detail && <p className="text-[13px] leading-snug text-muted-foreground">{summary.detail}</p>}
            {canvasCurrentScore !== null &&
              current.percent !== null &&
              Math.abs(current.percent - canvasCurrentScore) > 1 && (
                <CanvasCheck ours={current.percent} canvas={canvasCurrentScore} />
              )}
          </div>

          <div className="grid flex-1 grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-3">
            <div className="flex flex-col gap-3">
              <Card size="sm" className="shrink-0">
                <CardHeader>
                  <CardTitle>Projected final</CardTitle>
                  <CardDescription className="text-xs">
                    Your grade if every remaining item scores what its slider says. Sliders start at your usual score on
                    that kind of work. Your saved target is in Settings.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-sm">
                      <span className="text-muted-foreground">Target</span>
                      <select className={selectClass} value={target} onChange={(e) => setTarget(e.target.value)}>
                        {scale.map((s) => (
                          <option key={s.letter} value={s.letter}>
                            {s.letter}
                          </option>
                        ))}
                        <option value={PASS_TARGET}>Pass / Fail</option>
                      </select>
                    </label>
                    <span className="text-sm text-muted-foreground">
                      Projected final{" "}
                      <span className="figure text-lg text-foreground">{formatPercent(whatIfFinal.percent)}</span>{" "}
                      <span className="text-sm font-medium">{whatIfFinal.letter}</span>
                    </span>
                  </div>
                  {remaining.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => setWhatIfPct({})}>
                        Your usual
                      </Button>
                      {required.status === "achievable" && required.requiredPercent !== null && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setAll(() => Math.ceil(required.requiredPercent!))}
                        >
                          What I need ({Math.ceil(required.requiredPercent)}% each)
                        </Button>
                      )}
                      <Button size="sm" variant="outline" onClick={() => setAll(() => 100)}>
                        Best case
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>

              <details className="group rounded-[var(--radius-panel)] border bg-card shadow-[var(--shadow-box)]">
                <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
                  Show grade history and path to {goal}
                </summary>
                <div className="px-2 pb-3">
                  <Card size="sm" className="flex-1 border-0 shadow-none">
                    <CardHeader>
                      <CardTitle>Path to {goal}</CardTitle>
                      <CardDescription className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-xs">
                        <Key line="solid" color={color} label="Your grade" />
                        {planFinal !== null && <Key line="dashed" color={color} label={`Plan to reach ${goal}`} />}
                        <Key line="dotted" color="var(--muted-foreground)" label="At your pace" />
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex-1">
                      <GradeChart
                        points={history}
                        color={color}
                        targetPercent={targetPercent}
                        targetLabel={target}
                        timeZone={timeZone}
                        height={260}
                        showAxes
                        forecast={forecast}
                      />
                    </CardContent>
                  </Card>
                </div>
              </details>
            </div>

            <Card size="sm" className="min-h-0">
              <CardHeader>
                <CardTitle>What you can still change</CardTitle>
                <CardDescription className="text-xs">
                  {upcoming.length === 0
                    ? "Nothing left to score."
                    : plan.status === "needs-focus" && plan.focusCategoryName
                      ? `Biggest effect first. Starts at the plan: your usual averages, with ${plan.focusCategoryName} raised to reach ${goal}.`
                      : 'Biggest effect on your grade first. The tick marks your usual score; "needs" is what that item must score to reach your target with the others as set.'}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col">
                {upcoming.length > 0 && (
                  <ScrollArea
                    label="Upcoming work and scores to try"

                    innerClassName="overflow-x-hidden"
                  >
                    <ul className="divide-y px-2">
                      {upcoming.map((item) => {
                        const title = itemTitle(item.id);
                        const pct = pctFor(item.id);
                        const lever = leverList.find((l) => l.itemId === item.id);
                        return (
                          <li
                            key={item.id}
                            className="grid grid-cols-[minmax(0,12rem)_minmax(0,1fr)_7rem] items-center gap-3 py-1.5"
                            title={
                              lever ? `Each +10% on it adds ${lever.perTenPercent.toFixed(1)} to your grade` : undefined
                            }
                          >
                            <div className="min-w-0">
                              <div className="truncate text-sm font-medium" title={title}>
                                {title}
                              </div>
                              <div className="truncate text-xs text-muted-foreground">
                                {upcomingNote(item.id)} · {shareOf(item.id).toFixed(1)}% of grade
                              </div>
                            </div>
                            <div className="relative">
                              <Slider
                                value={[pct]}
                                min={0}
                                max={100}
                                step={1}
                                aria-label={`Score to try for ${title}`}
                                onValueChange={(v) =>
                                  setWhatIfPct((s) => ({
                                    ...s,
                                    [item.id]: Array.isArray(v) ? v[0] : (v as number),
                                  }))
                                }
                              />
                              <span
                                aria-hidden
                                title={`Your usual: ${usualPct(item.id)}%`}
                                className="pointer-events-none absolute top-1/2 h-3 w-px -translate-y-[170%] bg-foreground/50"
                                style={{ left: `${usualPct(item.id)}%` }}
                              />
                            </div>
                            <span className="text-right text-sm tabular-nums">
                              {pct}%
                              <span className="block text-xs text-muted-foreground">
                                {(neededById[item.id] ?? Infinity) > 100
                                  ? "out of reach"
                                  : neededById[item.id] === 0
                                    ? "goal is safe"
                                    : `needs ${Math.ceil(neededById[item.id]!)}%`}
                              </span>
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </ScrollArea>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Grade breakdown: the syllabus's categories and weights, and how far along each is */}
        <TabsContent value="breakdown" className="flex flex-col">
          <Card size="sm" className="min-h-0">
            <CardHeader>
              <CardTitle>How your grade is made up</CardTitle>
              <CardDescription className="text-xs">
                {input.mode === "weighted"
                  ? "Categories and weights come from your syllabus. Standing is your grade in that category so far; graded is how much of its work has a grade."
                  : "Points-based: every point counts the same. Categories group the work and apply drop rules."}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col">
              <ScrollArea
                label="Grade breakdown"

                innerClassName="[&_[data-slot=table-container]]:overflow-visible"
              >
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-muted shadow-[0_1px_0_var(--border)]">
                    <TableRow>
                      <TableHead>Category</TableHead>
                      <TableHead className="text-right">{input.mode === "weighted" ? "Weight" : "Points"}</TableHead>
                      <TableHead className="text-right">Standing</TableHead>
                      <TableHead className="w-[34%]">Graded</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {shownCategories.map((c) => {
                      const meta = categories.find((m) => m.id === c.categoryId);
                      const note = drops.find((d) => d.categoryId === c.categoryId);
                      const droppedText =
                        note && note.dropped.length > 0
                          ? `Dropping ${note.dropped
                              .map(
                                (d) =>
                                  `${byId.get(d.itemId)?.title ?? "item"}${d.percent !== null ? ` (${d.percent.toFixed(0)}%)` : ""}`,
                              )
                              .join(", ")}`
                          : null;
                      const rules = [
                        meta && meta.dropLowest > 0 ? `Lowest ${meta.dropLowest} dropped` : null,
                        droppedText,
                        meta?.notes && !/dropped/i.test(meta.notes) ? meta.notes : null,
                      ]
                        .filter(Boolean)
                        .join(" · ");
                      const { graded, total } = progressOf(c.categoryId);
                      const share = total > 0 ? (graded / total) * 100 : 0;
                      return (
                        <TableRow key={c.categoryId}>
                          <TableCell className="font-medium">
                            <div>{c.name}</div>
                            {rules && <div className="marginalia text-xs font-normal whitespace-normal">{rules}</div>}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {input.mode === "weighted" ? `${c.weight}%` : `${c.earned.toFixed(1)} / ${c.possible}`}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {c.percent === null ? (
                              <span className="text-muted-foreground">Not started</span>
                            ) : (
                              formatPercent(c.percent)
                            )}
                          </TableCell>
                          <TableCell>
                            {total === 0 ? (
                              <span className="text-xs text-muted-foreground">Nothing entered yet</span>
                            ) : (
                              <div className="flex items-center gap-2">
                                <div
                                  className="h-1.5 min-w-10 flex-1 overflow-hidden rounded-sm bg-muted"
                                  role="img"
                                  aria-label={`${graded} of ${total} graded`}
                                >
                                  <div className="h-full bg-primary" style={{ width: `${share}%` }} />
                                </div>
                                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                                  {graded} of {total} · {Math.round(share)}%
                                </span>
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </ScrollArea>
              {current.categories.length > shownCategories.length && (
                <p className="marginalia mt-2 text-xs">
                  Not shown: {current.categories.length - shownCategories.length} unused Canvas assignment group
                  {current.categories.length - shownCategories.length === 1 ? "" : "s"} with no weight.
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Assignments --------------------------------------------------------- */}
        <TabsContent value="assignments" className="flex flex-col">
          <p className="mb-1.5 shrink-0 text-xs text-muted-foreground">
            Edit a score or status; everything above updates immediately and changes save automatically.
          </p>
          <ScrollArea
            label="Assignments"
            className="rounded-sm border"
            innerClassName="[&_[data-slot=table-container]]:overflow-visible"
          >
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-muted shadow-[0_1px_0_var(--border)]">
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
                      <TableCell className="py-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium">{a.title}</span>
                          {a.isExtraCredit && <Badge variant="secondary">Extra credit</Badge>}
                          {dropped.has(a.id) && <Badge variant="outline">Dropped</Badge>}
                        </div>
                      </TableCell>
                      <TableCell className="py-1 text-muted-foreground">{a.categoryName}</TableCell>
                      <TableCell className="py-1 whitespace-nowrap text-muted-foreground">
                        {a.dueAt ? `${formatDay(ymdInTz(a.dueAt, timeZone))} ${formatTime(a.dueAt, timeZone)}` : "—"}
                      </TableCell>
                      <TableCell className="py-1">
                        <ScoreInput
                          key={`${a.id}:${r.score}`}
                          value={r.score}
                          max={a.pointsPossible}
                          label={`Score for ${a.title}`}
                          onCommit={(score) => save(a, { score, status: r.status })}
                        />
                      </TableCell>
                      <TableCell className="py-1 text-right tabular-nums">{formatPercent(pct, 0)}</TableCell>
                      <TableCell className="py-1">
                        <select
                          className={selectClass}
                          value={r.status}
                          aria-label={`Status for ${a.title}`}
                          onChange={(e) =>
                            save(a, {
                              score: r.score,
                              status: e.target.value as AssignmentStatus,
                            })
                          }
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </TableCell>
                      <TableCell className="py-1 text-xs" aria-live="polite">
                        {saveState[a.id] === "saving" && <span className="text-muted-foreground">Saving…</span>}
                        {saveState[a.id] === "saved" && (
                          <span className="text-emerald-700 dark:text-emerald-400">Saved</span>
                        )}
                        {saveState[a.id] === "error" && <span className="text-destructive">Not saved</span>}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </ScrollArea>
          <AddAssignmentForm courseId={courseId} categories={categories} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ---------------------------------------------------------------------------

function Key({ line, color, label }: { line: "solid" | "dashed" | "dotted"; color: string; label: string }) {
  const dash = line === "solid" ? undefined : line === "dashed" ? "5 4" : "2 3";
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg width="22" height="6" aria-hidden>
        <line
          x1="0"
          y1="3"
          x2="22"
          y2="3"
          stroke={color}
          strokeWidth={line === "dotted" ? 1.5 : 2}
          strokeDasharray={dash}
        />
      </svg>
      {label}
    </span>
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
