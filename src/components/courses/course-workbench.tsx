"use client";

/**
 * Live grade workbench for one course: where you stand in a sentence, the key
 * numbers, and four tabs (Overview, Plan my grade, Categories, Assignments).
 *
 * The grade engine runs here in the browser, so every edit and slider move
 * recomputes instantly. Score/status edits are also saved via server action.
 */

import { ChevronRight } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { GapBar } from "@/components/courses/gap-bar";
import { GradeChart } from "@/components/courses/grade-chart";
import { StandingBadge } from "@/components/grades/standing-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Hint } from "@/components/ui/hint";
import { Input } from "@/components/ui/input";
import { nativeSelectClass } from "@/components/ui/native-select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { updateAssignmentGrade } from "@/lib/actions";
import type { AssignmentRow, ChartPoint } from "@/lib/data/courses";
import { formatDay, formatTime, ymdInTz } from "@/lib/dates";
import { formatPercent } from "@/lib/format";
import {
  computeGrade,
  courseStanding,
  currentGrade,
  DEFAULT_GRADE_SCALE,
  dropNotes,
  highestReachable,
  levers,
  PASS_TARGET,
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
} from "@/lib/grades";
import { cn } from "@/lib/utils";

const STATUSES: AssignmentStatus[] = ["upcoming", "submitted", "graded", "missing", "excused"];

const selectClass = nativeSelectClass;

interface Props {
  input: CourseGradeInput;
  assignments: AssignmentRow[];
  categories: { id: string; name: string; weight: number; dropLowest: number; notes: string | null }[];
  targetGrade: string;
  /** The student's own passing line for a Pass / Fail target, or null for the scale's lowest passing letter. */
  passingPercent: number | null;
  timeZone: string;
  canvasCurrentScore: number | null;
  /** Grade over time and the course color, for the path chart. */
  history: ChartPoint[];
  color: string;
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
  input,
  assignments,
  categories,
  targetGrade,
  passingPercent,
  timeZone,
  canvasCurrentScore,
  history,
  color,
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
    () => ({ ...input, items: input.items.map((i) => (rows[i.id] ? { ...i, ...rows[i.id] } : i)) }),
    [input, rows],
  );
  const current = useMemo(() => currentGrade(live), [live]);
  const targetPercent = targetPercentFor(target, scale, passingPercent);
  // "Path to A" / "Path to passing".
  const goal = isPassTarget(target) ? "passing" : target;
  const required = useMemo(() => requiredAverage(live, targetPercent), [live, targetPercent]);
  const standing = courseStanding(current.percent, required);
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

  // The score to aim for on each remaining item: the realistic plan, rounded up so it still reaches the target.
  const aimFor = (id: string): number | null => {
    if (required.status === "locked") return null;
    const pct = plan.percentByItem[id];
    return pct === undefined ? null : Math.min(100, Math.ceil(pct - 1e-9));
  };

  // Sliders start at the plan (or your pace when there's no plan to reach the target).
  const defaultPct = Math.round(Math.min(100, current.percent ?? 85));
  const baselinePct = (id: string): number => {
    if (required.status !== "locked" && plan.percentByItem[id] !== undefined) return aimFor(id) ?? defaultPct;
    return Math.round(pace.assumedPercent[id] ?? defaultPct);
  };
  const pctFor = (id: string) => whatIfPct[id] ?? baselinePct(id);
  const overrides: ScoreOverrides = Object.fromEntries(
    remaining.map((i) => [i.id, (pctFor(i.id) / 100) * i.pointsPossible]),
  );
  const whatIfFinal = whatIf(live, overrides).final;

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

  const itemsLeft = required.remainingItemIds.length;

  const [tab, setTab] = useState("summary");
  // The summary shows only the few things worth doing now; everything else is a click away.
  // Submitted work is only waiting on a grade; there's nothing to do about it.
  const isSubmitted = (itemId: string) => byId.get(itemId)?.status === "submitted";
  const waitingOnGrades = remaining.filter((i) => isSubmitted(i.id)).length;
  const topLevers = leverList.filter((l) => !isSubmitted(l.itemId)).slice(0, 3);
  const comingUp = remaining
    .map((i) => byId.get(i.id))
    .filter((a): a is AssignmentRow => !!a?.dueAt && a.status !== "submitted")
    .sort((x, y) => x.dueAt!.getTime() - y.dueAt!.getTime())
    .slice(0, 3);
  const DETAIL_TABS = [
    { value: "path", label: "Path & levers", hint: "Grade chart and every item left, ranked" },
    { value: "plan", label: "Plan my grade", hint: "Try scores and other targets" },
    { value: "categories", label: "Categories", hint: "Weights, drops and where you stand in each" },
    { value: "assignments", label: "Assignments", hint: `All ${assignments.length}, with scores you can edit` },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <Tabs value={tab} onValueChange={(v) => setTab(String(v))} className="min-h-0 flex-1">
        <TabsList>
          <TabsTrigger value="summary">Summary</TabsTrigger>
          <TabsTrigger value="path">Path &amp; levers</TabsTrigger>
          <TabsTrigger value="plan">Plan my grade</TabsTrigger>
          <TabsTrigger value="categories">Categories</TabsTrigger>
          <TabsTrigger value="assignments">Assignments ({assignments.length})</TabsTrigger>
        </TabsList>

        {/* Summary: where you stand and what to do, nothing more ------------- */}
        <TabsContent value="summary" className="flex min-h-0 flex-col gap-3">
          {/* Where you stand, in a sentence ------------------------------------ */}
          <div className={cn("shrink-0 border-l-2 pl-3", TONE_BORDER[summary.tone])}>
            <p className="font-heading text-[17px] leading-snug font-semibold" title={summary.detail ?? undefined}>
              {summary.headline}
            </p>
            {summary.detail && (
              <p className="text-[13px] leading-snug text-muted-foreground short:hidden">{summary.detail}</p>
            )}
          </div>

          <div className="grid shrink-0 grid-cols-4 divide-x border-y border-rule-strong">
            <Stat label="Current grade" value={formatPercent(current.percent)} sub={current.letter ?? "—"}>
              {canvasCurrentScore !== null && <CanvasCheck ours={current.percent} canvas={canvasCurrentScore} />}
            </Stat>
            <Stat
              label={
                <Hint note="Your final grade if every remaining item scores what you've averaged in its category so far.">
                  If you keep your pace
                </Hint>
              }
              value={formatPercent(pace.percent)}
              sub={`${pace.letter ?? "—"} · range ${formatPercent(required.floorPercent, 0)}–${formatPercent(required.ceilingPercent, 0)}`}
            />
            <Stat label="Target" value={target} sub={`${targetPercent}%+ needed`}>
              <StandingBadge standing={standing} className="mt-0.5" />
            </Stat>
            <Stat
              label={
                <Hint note="The same score on every remaining item that lands exactly on your target. Plan my grade shows a version that uses your own strengths.">
                  Needed on remaining work
                </Hint>
              }
              value={
                required.status === "locked"
                  ? "Locked in"
                  : required.requiredPercent === null
                    ? "Out of reach"
                    : formatPercent(required.requiredPercent)
              }
              sub={`${itemsLeft} item${itemsLeft === 1 ? "" : "s"} left`}
            />
          </div>
          <GapBar
            current={current.percent}
            needed={required.status === "achievable" ? required.requiredPercent : null}
            target={targetPercent}
            targetLabel={target}
          />

          <div className="grid min-h-0 flex-1 grid-cols-2 gap-x-6 gap-y-2 short:gap-y-1">
            <section className="flex min-h-0 flex-col" aria-labelledby="do-next">
              <h3 id="do-next" className="label-caps mb-1">
                Do next
              </h3>
              {topLevers.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing left to earn in this course.</p>
              ) : (
                <ol className="space-y-1.5 text-sm">
                  {topLevers.map((l) => {
                    const aim = aimFor(l.itemId);
                    return (
                      <li key={l.itemId} className="flex items-baseline gap-2">
                        <span className="truncate font-medium">{itemTitle(l.itemId)}</span>
                        <span className="leader" aria-hidden />
                        <span className="shrink-0 text-muted-foreground tabular-nums">
                          {l.shareOfFinal.toFixed(1)}% of grade
                          {aim !== null && <> · aim {aim}%+</>}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
            <section className="flex min-h-0 flex-col" aria-labelledby="coming-up">
              <h3 id="coming-up" className="label-caps mb-1">
                Coming up
              </h3>
              {comingUp.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing scheduled.</p>
              ) : (
                <ol className="space-y-1.5 text-sm">
                  {comingUp.map((a) => (
                    <li key={a.id} className="flex items-baseline gap-2">
                      <span className="truncate font-medium">{a.title}</span>
                      <span className="leader" aria-hidden />
                      <span className="shrink-0 text-muted-foreground tabular-nums">
                        {formatDay(ymdInTz(a.dueAt!, timeZone))}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
              {waitingOnGrades > 0 && (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {waitingOnGrades} submitted, waiting on {waitingOnGrades === 1 ? "a grade" : "grades"}.
                </p>
              )}
            </section>
          </div>

          {/* The detail lives a click away, so this screen stays readable. */}
          <nav aria-label="Course details" className="grid shrink-0 grid-cols-4 gap-2 short:gap-1.5">
            {DETAIL_TABS.map((d) => (
              <button
                key={d.value}
                type="button"
                onClick={() => setTab(d.value)}
                className="group rounded-md border border-rule-strong px-3 py-1.5 text-left transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="flex items-center justify-between text-sm font-medium">
                  {d.label}
                  <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </span>
                <span className="block truncate text-xs text-muted-foreground short:hidden">{d.hint}</span>
              </button>
            ))}
          </nav>
        </TabsContent>

        {/* Path & levers: the chart, and everything left ranked */}
        <TabsContent value="path" className="grid min-h-0 grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
          <Card size="sm" className="min-h-0">
            <CardHeader>
              <CardTitle>Path to {goal}</CardTitle>
              <CardDescription className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-xs">
                <Key line="solid" color={color} label="Your grade" />
                {planFinal !== null && <Key line="dashed" color={color} label={`Plan to reach ${goal}`} />}
                <Key line="dotted" color="var(--muted-foreground)" label="At your pace" />
              </CardDescription>
            </CardHeader>
            <CardContent className="min-h-0 flex-1">
              <GradeChart
                points={history}
                color={color}
                targetPercent={targetPercent}
                targetLabel={target}
                timeZone={timeZone}
                height="100%"
                showAxes
                forecast={forecast}
              />
            </CardContent>
          </Card>

          <Card size="sm" className="min-h-0">
            <CardHeader>
              <CardTitle>Biggest levers</CardTitle>
              <CardDescription className="text-xs">
                Remaining work, by how much of your grade is at stake.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex min-h-0 flex-1 flex-col">
              {leverList.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing left to earn in this course.</p>
              ) : (
                <ScrollArea label="Remaining work by effect on your grade" rows="li" innerClassName="-mx-1 px-1">
                  <ul className="divide-y">
                    {leverList.map((l) => {
                      const aim = aimFor(l.itemId);
                      return (
                        <li key={l.itemId} className="py-1.5">
                          <div className="flex items-baseline gap-2 text-sm">
                            <span className="truncate font-medium">{itemTitle(l.itemId)}</span>
                            <span className="leader" aria-hidden />
                            <span className="figure shrink-0 text-[15px]">{l.shareOfFinal.toFixed(1)}%</span>
                          </div>
                          <p className="marginalia text-xs">
                            Each +10% on it adds {l.perTenPercent.toFixed(1)} to your grade
                            {aim !== null && <> · aim for {aim}%+</>}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Plan my grade: target, presets, sliders ----------------------------- */}
        <TabsContent value="plan" className="grid min-h-0 grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-3">
          <Card size="sm" className="min-h-0">
            <CardHeader>
              <CardTitle>Plan my grade</CardTitle>
              <CardDescription className="text-xs">
                Pick a target, start from a plan, then drag scores to try your own.
              </CardDescription>
            </CardHeader>
            <CardContent className="min-h-0 flex-1 space-y-3">
              <label className="flex items-center gap-3 text-sm">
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
              <p className="text-xs text-muted-foreground">
                Changing the target here doesn&apos;t save it; set your saved target in Settings.
              </p>
              <div className="flex shrink-0 flex-wrap items-baseline justify-between gap-2 border-y border-rule-strong px-1 py-1.5">
                <span className="text-sm text-muted-foreground">Final grade with these scores</span>
                <span className="figure text-xl">
                  {formatPercent(whatIfFinal.percent)}{" "}
                  <span className="text-sm font-medium text-muted-foreground">{whatIfFinal.letter}</span>
                </span>
              </div>
              {remaining.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => setWhatIfPct({})}>
                    Plan
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setAll((id) => pace.assumedPercent[id] ?? defaultPct)}
                  >
                    My pace
                  </Button>
                  {required.status === "achievable" && required.requiredPercent !== null && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setAll(() => Math.ceil(required.requiredPercent!))}
                    >
                      Even ({Math.ceil(required.requiredPercent)}%)
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => setAll(() => 100)}>
                    All 100%
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card size="sm" className="min-h-0">
            <CardHeader>
              <CardTitle>Scores on remaining work</CardTitle>
              <CardDescription className="text-xs">
                {remaining.length === 0
                  ? "Nothing left to score."
                  : plan.status === "needs-focus" && plan.focusCategoryName
                    ? `Starts at the plan: your usual averages, with ${plan.focusCategoryName} raised to reach ${goal}.`
                    : "Starts at the plan for your target, or your pace when it's already on track."}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex min-h-0 flex-1 flex-col">
              {remaining.length > 0 && (
                <ScrollArea label="Scores on remaining work" rows="li" innerClassName="overflow-x-hidden">
                  <ul className="space-y-1 px-2 py-1">
                    {remaining.map((item) => {
                      const title = itemTitle(item.id);
                      const pct = pctFor(item.id);
                      return (
                        <li
                          key={item.id}
                          className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)_7.5rem] items-center gap-3"
                        >
                          <span className="truncate text-sm" title={title}>
                            {title}{" "}
                            <span className="text-xs text-muted-foreground">
                              {leverList.find((l) => l.itemId === item.id)?.shareOfFinal.toFixed(1)}%
                            </span>
                          </span>
                          <Slider
                            value={[pct]}
                            min={0}
                            max={100}
                            step={1}
                            aria-label={`What-if score for ${title}`}
                            onValueChange={(v) =>
                              setWhatIfPct((s) => ({ ...s, [item.id]: Array.isArray(v) ? v[0] : (v as number) }))
                            }
                          />
                          <span className="text-right text-sm tabular-nums">
                            {pct}%{" "}
                            <span className="text-xs text-muted-foreground">
                              ({((pct / 100) * item.pointsPossible).toFixed(0)}/{item.pointsPossible})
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
        </TabsContent>

        {/* Categories ------------------------------------------------------------ */}
        <TabsContent value="categories" className="flex min-h-0 flex-col">
          <Card size="sm" className="min-h-0">
            <CardHeader>
              <CardTitle>Where your grade comes from</CardTitle>
              <CardDescription className="text-xs">
                {input.mode === "weighted"
                  ? "Each category's grade so far, and how much of your final grade it's worth."
                  : "Points-based: every point counts the same; categories group work and apply drop rules."}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex min-h-0 flex-1 flex-col">
              <ScrollArea
                label="Grade categories"
                rows="tbody tr"
                innerClassName="[&_[data-slot=table-container]]:overflow-visible"
              >
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_var(--border)]">
                    <TableRow>
                      <TableHead>Category</TableHead>
                      <TableHead className="text-right">{input.mode === "weighted" ? "Worth" : "Points"}</TableHead>
                      <TableHead className="text-right">Your grade</TableHead>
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
                      return (
                        <TableRow key={c.categoryId}>
                          <TableCell className="font-medium">
                            <div className="flex items-baseline gap-2">
                              <span>{c.name}</span>
                              <span className="leader" aria-hidden />
                            </div>
                            {rules && <div className="marginalia text-xs font-normal whitespace-normal">{rules}</div>}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {input.mode === "weighted" ? `${c.weight}%` : `${c.earned.toFixed(1)} / ${c.possible}`}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{formatPercent(c.percent)}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </ScrollArea>
              {current.categories.length > shownCategories.length && (
                <p className="marginalia mt-2 text-xs short:hidden">
                  Not shown: {current.categories.length - shownCategories.length} unused Canvas group
                  {current.categories.length - shownCategories.length === 1 ? "" : "s"} with no weight.
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Assignments --------------------------------------------------------- */}
        <TabsContent value="assignments" className="flex min-h-0 flex-col">
          <p className="mb-1.5 shrink-0 text-xs text-muted-foreground short:hidden">
            Edit a score or status; everything above updates immediately and changes save automatically.
          </p>
          <ScrollArea
            label="Assignments"
            rows="tbody tr"
            className="rounded-sm border"
            innerClassName="[&_[data-slot=table-container]]:overflow-visible"
          >
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_var(--border)]">
                <TableRow>
                  <TableHead>Assignment</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Due</TableHead>
                  <TableHead>Score</TableHead>
                  <TableHead className="text-right">%</TableHead>
                  <TableHead>Aim for</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-16" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {assignments.map((a) => {
                  const r = rows[a.id];
                  const pct = r.score !== null && a.pointsPossible > 0 ? (r.score / a.pointsPossible) * 100 : null;
                  const aim = aimFor(a.id);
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
                      <TableCell className="py-1 tabular-nums text-muted-foreground">
                        {aim === null ? "—" : `${aim}%+`}
                      </TableCell>
                      <TableCell className="py-1">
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

function Stat({
  label,
  value,
  sub,
  children,
}: {
  label: React.ReactNode;
  value: string;
  sub?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="px-3 py-1.5 first:pl-1 short:py-1">
      <div className="label-caps">{label}</div>
      <div className="figure text-[20px] leading-6">{value}</div>
      {sub && <div className="text-xs text-muted-foreground short:hidden">{sub}</div>}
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
