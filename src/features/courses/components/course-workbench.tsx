"use client";

/**
 * Live grade workbench for one course, in four tabs: Outlook (the goal and projected
 * final, and the scores you can still change), What if (a sandbox for pretend scores), Grade breakdown (the
 * syllabus's categories and how far along each is), and Assignments.
 *
 * The grade engine runs here in the browser, so every edit and slider move
 * recomputes instantly. Score/status edits are also saved via server action.
 */

import { GradeLetter } from "@/shared/components/grade-letter";
import { InfoTitle } from "@/shared/components/info-button";
import { useMemo, useState, useTransition } from "react";
import { buildWhatIf, decodeScenario, neededOn, type ScenarioEdits } from "@/features/courses/lib/what-if";
import { WhatIfTab, type WhatIfItemInfo } from "./what-if-tab";
import { GradeChart } from "@/features/courses/components/grade-chart";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { AddAssignmentForm } from "./add-assignment-form";
import { PasteGradesForm } from "./paste-grades-form";
import { CourseCompletion, type CompletionState } from "./course-completion";
import { AssignmentsList, type RowState, type SaveState } from "./assignments-list";
import { nativeSelectClass } from "@/shared/ui/native-select";
import { ScrollArea } from "@/shared/ui/scroll-area";
import { Slider } from "@/shared/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { updateAssignmentGrade } from "@/features/courses/actions";
import { syncNow } from "@/features/data/canvas/actions";
import type { CanvasCheck } from "@/features/courses/lib/canvas-check";
import type { AssignmentRow, ChartPoint } from "@/shared/data/courses";
import { formatDay, ymdInTz } from "@/shared/lib/dates";
import { ceilHundredth, formatPercent } from "@/shared/lib/format";
import {
  computeGrade,
  currentGrade,
  dropNotes,
  levers,
  PASS_TARGET,
  UNCATEGORIZED_ID,
  isPassTarget,
  targetPercentFor,
  paceProjection,
  realisticPlan,
  remainingItems,
  requiredAverage,
  whatIf,
  type AssignmentStatus,
  type CourseGradeInput,
  type ScoreOverrides,
} from "@/shared/grades";
import { cn } from "@/shared/lib/utils";
import { DEFAULT_GRADE_SCALE } from "@/shared/config";

const selectClass = nativeSelectClass;
const panelClass = "rounded-[var(--radius-panel)] border bg-card p-6 shadow-[var(--shadow-box)]";

const COURSE_MENU = [
  { value: "plan", label: "Outlook" },
  { value: "whatif", label: "What if" },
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
  /** How the grade Canvas last reported compares with ours; null when there is nothing to say. */
  canvasCheck: CanvasCheck | null;
  /** The day Canvas's score was stored, as text ("Dec 3"), or null. */
  canvasDay: string | null;
  /** Grade over time and the course color, for the path chart. */
  history: ChartPoint[];
  color: string;
  /** Which view opens first: "plan", "breakdown" or "assignments"; anything else opens "plan". */
  initialTab?: string;
  /** A shared scenario from the address (?s=), as "id:percent,..."; read once when the page opens. */
  initialScenario?: string;
  /** Open the "Add your current grades" box on the Assignments view (a link from the Advisor card, ?grades=1). */
  initialGradesOpen?: boolean;
  /** GPA points per letter on the student's scale, to show what a letter change is worth. */
  gpaPoints?: Record<string, number>;
  /** Whether the course is marked completed and graded, and with what mark. */
  completion: CompletionState;
}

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
  canvasCheck,
  canvasDay,
  history,
  color,
  initialTab,
  initialScenario,
  initialGradesOpen = false,
  gpaPoints = {},
  completion,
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
  const leverList = useMemo(() => levers(live), [live]);
  const drops = useMemo(() => dropNotes(live), [live]);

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
  // The sliders have been moved: the chart draws where they lead.
  const tried = Object.keys(whatIfPct).length > 0;
  const forecast =
    lastDue > 0
      ? { endT: lastDue, plan: planFinal, pace: pace.percent, tryIt: tried ? whatIfFinal.percent : null }
      : undefined;

  const cushion = whatIfFinal.percent === null ? null : whatIfFinal.percent - targetPercent;
  const needText =
    required.status === "locked"
      ? `${isPassTarget(target) ? "Passing" : target} is locked in.`
      : required.status === "impossible" || required.requiredPercent === null
        ? `${isPassTarget(target) ? "Passing" : target} is out of reach now.`
        : `Needs ${ceilHundredth(required.requiredPercent).toFixed(2)}% on average across what's left.`;
  // Today, for the chart's Today line; read once in the browser (the chart only draws there).
  const [now] = useState(() => Date.now());

  // The What if tab's pretend scores. Never saved; they live here and in the address.
  const [scenario, setScenario] = useState<ScenarioEdits>(() => decodeScenario(initialScenario, input));
  const whatIfInfo = useMemo(
    () =>
      new Map<string, WhatIfItemInfo>(
        input.items.map((i) => [
          i.id,
          {
            id: i.id,
            title: itemTitle(i.id),
            categoryName: categories.find((c) => c.id === i.categoryId)?.name ?? "Uncategorized",
            dueAt: byId.get(i.id)?.dueAt?.getTime() ?? null,
          },
        ]),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [input, assignments, categories],
  );

  const [tab, setTab] = useState<string>(COURSE_MENU.some((m) => m.value === initialTab) ? initialTab! : "plan");
  const [gradesOpen, setGradesOpen] = useState(initialGradesOpen);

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
      {/* The course menu runs across the top; the chosen page is below it. */}
      <Tabs value={tab} onValueChange={(v) => setTab(String(v))} className="min-h-0 flex-1 gap-5">
        <TabsList
          aria-label="Course menu"
          variant="default"
          className="ui-pill-track h-auto justify-start max-sm:flex max-sm:w-full"
        >
          {COURSE_MENU.map(({ value, label }) => (
            <TabsTrigger
              key={value}
              value={value}
              className="ui-tab h-auto flex-none rounded-full border-0 px-4 py-1.5 text-sm font-medium text-muted-foreground data-active:bg-card data-active:text-foreground data-active:shadow-[var(--shadow-box)] dark:data-active:bg-card after:hidden max-sm:flex-1 max-sm:justify-center max-sm:px-1 max-sm:text-[0.8125rem]"
            >
              {label}
              {value === "assignments" && <span className="ml-1 max-sm:hidden">({assignments.length})</span>}
            </TabsTrigger>
          ))}
        </TabsList>

        {/* Outlook: three figures (projected, cushion, goal) over the path chart, then the scores you can still change */}
        <TabsContent
          value="plan"
          className="grid max-w-6xl content-start gap-4 lg:grid-cols-[minmax(0,1fr)_25rem] lg:items-start"
        >
          <section className={cn(panelClass, "lg:col-start-1")} aria-label="Outlook">
            <div className="grid grid-cols-1 gap-y-4 sm:grid-cols-3 sm:divide-x">
              <div className="sm:pr-5">
                <InfoTitle
                  label="About the projected final"
                  className="label-caps"
                  note={
                    <>
                      Your final grade if every remaining item scores what its slider below says. Sliders start at your
                      typical score on that kind of work.
                    </>
                  }
                >
                  Projected
                </InfoTitle>
                <div className="mt-1 flex items-center gap-2">
                  <span className="figure text-4xl tabular-nums">{formatPercent(whatIfFinal.percent)}</span>
                  <GradeLetter grade={whatIfFinal.letter} className="text-lg" />
                </div>
              </div>
              <div className="sm:px-5">
                <h2 className="label-caps">
                  {cushion !== null && cushion < 0 ? `Short of ${goal}` : `Cushion over ${goal}`}
                </h2>
                <div
                  className={cn(
                    "figure mt-1 text-4xl tabular-nums",
                    cushion === null
                      ? ""
                      : cushion >= 0
                        ? "text-emerald-700 dark:text-emerald-400"
                        : "text-amber-700 dark:text-amber-400",
                  )}
                >
                  {cushion === null ? "—" : `${cushion >= 0 ? "+" : "−"}${Math.abs(cushion).toFixed(2)}`}
                </div>
                <p className="text-xs text-muted-foreground">points of course grade</p>
              </div>
              <div className="sm:pl-5">
                <label className="label-caps" htmlFor="outlook-goal">
                  Goal
                </label>
                <div className="mt-1.5">
                  <select
                    id="outlook-goal"
                    className={cn(selectClass, "text-base")}
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                  >
                    {scale.map((s) => (
                      <option key={s.letter} value={s.letter}>
                        {s.letter}
                      </option>
                    ))}
                    <option value={PASS_TARGET}>Pass / Fail</option>
                  </select>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">{needText}</p>
              </div>
            </div>
            {canvasCheck && (
              <div className="mt-3">
                <CanvasCheckLine check={canvasCheck} day={canvasDay} />
              </div>
            )}
            {!Object.values(rows).some((r) => r.score !== null) && (
              <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-accent/60 px-3 py-2 text-sm">
                <span>No scores in this course yet.</span>
                <button
                  type="button"
                  className="font-medium text-primary underline"
                  onClick={() => {
                    setGradesOpen(true);
                    setTab("assignments");
                  }}
                >
                  Add your scores: upload a screenshot
                </button>
              </p>
            )}
          </section>

          {/* Beside the sliders on a wide screen. On a phone it sits in the page (pinned, it hid the sliders); the
              sliders' own pinned line shows the projected grade instead. */}
          <section
            className={cn(panelClass, "max-lg:px-3 max-lg:py-4 lg:col-start-1 lg:row-start-2")}
            aria-label="Path to your goal"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 className="label-caps">Path to {goal}</h2>
              {tried && whatIfFinal.percent !== null && (
                <p className="text-sm font-medium tabular-nums">
                  Your try {formatPercent(whatIfFinal.percent)}
                  <GradeLetter grade={whatIfFinal.letter} className="ml-1.5 text-sm" />
                </p>
              )}
            </div>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-xs text-muted-foreground">
              <Key line="solid" color={color} label="Your grade" />
              <Key line="dotted" color={color} label="At your pace" />
              {planFinal !== null && <Key line="dashed" color="var(--foreground)" label={`Plan to reach ${goal}`} />}
              {tried && <Key line="solid" color="var(--primary)" label="Your try" />}
            </p>
            <div className="mt-2 h-64 lg:mt-3 lg:h-[300px]">
              <GradeChart
                points={history}
                color={color}
                targetPercent={targetPercent}
                targetLabel={target}
                timeZone={timeZone}
                height="100%"
                showAxes
                forecast={forecast}
                zones={scale}
                now={now}
              />
            </div>
          </section>

          <section
            className={cn(
              panelClass,
              // Fills the column beside the chart when its list is short; a long list is capped at the screen and stays in view.
              "lg:sticky lg:top-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-stretch lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto",
            )}
            aria-label="What you can still change"
          >
            {/* Phones: the projected grade stays in view while you drag a slider. */}
            {remaining.length > 0 && (
              <div
                className="sticky -top-4 z-10 -mx-6 -mt-6 mb-4 flex items-center justify-between gap-3 rounded-t-[var(--radius-panel)] border-b bg-card/95 px-6 py-2.5 backdrop-blur lg:hidden"
                aria-live="polite"
              >
                <span className="text-sm">
                  Projected <span className="font-semibold tabular-nums">{formatPercent(whatIfFinal.percent)}</span>
                  <GradeLetter grade={whatIfFinal.letter} className="ml-1.5 text-sm" />
                </span>
                {cushion !== null && (
                  <span
                    className={cn(
                      "text-sm font-medium tabular-nums",
                      cushion >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400",
                    )}
                  >
                    {cushion >= 0 ? "+" : "−"}
                    {Math.abs(cushion).toFixed(2)} {cushion >= 0 ? "over" : "short of"} {goal}
                  </span>
                )}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <InfoTitle
                label="About these scores"
                className="label-caps"
                note={
                  <>
                    Biggest effect first. Drag a slider to try a score. &ldquo;Needs&rdquo; is what that item must score
                    to reach your goal with the others as set.
                    {plan.status === "needs-focus" && plan.focusCategoryName
                      ? ` Sliders start at the plan, with ${plan.focusCategoryName} raised.`
                      : ""}
                  </>
                }
              >
                What you can still change
              </InfoTitle>
              {remaining.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => setWhatIfPct({})}>
                    {tried ? "Reset" : "Typical"}
                  </Button>
                  {required.status === "achievable" && required.requiredPercent !== null && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setAll(() => Math.ceil(required.requiredPercent!))}
                    >
                      Goal pace
                      <span className="ml-1.5 tabular-nums text-muted-foreground">
                        {ceilHundredth(required.requiredPercent).toFixed(2)}%
                      </span>
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => setAll(() => 100)}>
                    Perfect
                  </Button>
                </div>
              )}
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              {upcoming.length > 0 && (
                <p className="flex items-center gap-4 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden className="h-3 w-0.5 rounded-full bg-foreground/45" />
                    Your typical
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden className="h-3 w-0.5 rounded-full bg-primary" />
                    Needed for {goal}
                  </span>
                </p>
              )}
            </div>
            {upcoming.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">Nothing left to score.</p>
            ) : (
              <ul className="mt-3 divide-y">
                {upcoming.map((item) => {
                  const title = itemTitle(item.id);
                  const pct = pctFor(item.id);
                  const typical = usualPct(item.id);
                  const needed = neededById[item.id] ?? Infinity;
                  const showNeed = needed > 0 && needed <= 100;
                  const needLabel =
                    needed > 100 ? "out of reach" : needed <= 0 ? "goal is safe" : `needs ${Math.ceil(needed)}%`;
                  return (
                    <li
                      key={item.id}
                      className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-center gap-x-4 gap-y-2.5 py-3.5"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium" title={title}>
                          {title}
                        </div>
                        <div className="truncate text-xs text-muted-foreground">
                          {upcomingNote(item.id)} · {shareOf(item.id).toFixed(1)}% of grade
                        </div>
                      </div>
                      <div className="relative order-3 col-span-2 pt-2">
                        <span
                          aria-hidden
                          title={`Your typical: ${typical}%`}
                          className="pointer-events-none absolute top-0 h-2.5 w-0.5 -translate-x-1/2 rounded-full bg-foreground/45"
                          style={{ left: `${typical}%` }}
                        />
                        {showNeed && (
                          <span
                            aria-hidden
                            title={`Needed for ${goal}: ${Math.ceil(needed)}%`}
                            className="pointer-events-none absolute top-0 h-2.5 w-0.5 -translate-x-1/2 rounded-full bg-primary"
                            style={{ left: `${Math.min(100, Math.ceil(needed))}%` }}
                          />
                        )}
                        <Slider
                          value={[pct]}
                          min={0}
                          max={100}
                          step={1}
                          aria-label={`Score to try for ${title}`}
                          aria-valuetext={`${pct}%, ${needLabel}`}
                          onValueChange={(v) =>
                            setWhatIfPct((s) => ({
                              ...s,
                              [item.id]: Array.isArray(v) ? v[0] : (v as number),
                            }))
                          }
                        />
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-medium tabular-nums">{pct}%</div>
                        <div
                          className={cn(
                            "text-xs tabular-nums",
                            needed > 100
                              ? "text-destructive"
                              : needed <= 0
                                ? "text-emerald-700 dark:text-emerald-400"
                                : pct >= needed
                                  ? "text-muted-foreground"
                                  : "text-amber-700 dark:text-amber-400",
                          )}
                        >
                          {needLabel}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </TabsContent>

        <TabsContent value="whatif" className="flex flex-col">
          <WhatIfTab live={live} info={whatIfInfo} edits={scenario} setEdits={setScenario} gpaPoints={gpaPoints} />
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
              <ScrollArea label="Grade breakdown">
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
                                  `${byId.get(d.itemId)?.title ?? "item"}${d.percent !== null ? ` (${d.percent.toFixed(2)}%)` : ""}`,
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
          <p className="mb-3 shrink-0 text-xs text-muted-foreground">
            Tap an assignment to change its score or status. Everything else updates at once and saves automatically.
          </p>
          <CourseCompletion
            courseId={courseId}
            letters={scale.map((e) => e.letter)}
            completion={completion}
            calculatedPercent={current.percent}
            calculatedLetter={current.letter}
            ungradedCount={
              assignments.filter((a) => {
                const r = rows[a.id] ?? { score: a.score, status: a.status };
                return r.score === null && (r.status === "upcoming" || r.status === "submitted");
              }).length
            }
          />
          <AssignmentsList
            assignments={assignments}
            rows={rows}
            saveState={saveState}
            dropped={dropped}
            timeZone={timeZone}
            onSave={save}
          />
          <PasteGradesForm courseId={courseId} defaultOpen={gradesOpen} key={String(gradesOpen)} />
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

function CanvasCheckLine({ check, day }: { check: CanvasCheck; day: string | null }) {
  const [pending, startSync] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const when = day ? ` on ${day}` : "";
  return (
    <div
      className={cn(
        "mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs",
        check.kind === "differs" ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground",
      )}
    >
      {check.kind === "differs" ? (
        <span>
          Canvas reported {check.canvas.toFixed(2)}%{when}, more than 1 point from this grade. Usually a Canvas rule
          this page doesn&apos;t model, or grades Canvas hides.
        </span>
      ) : (
        <span>
          Canvas last reported {check.canvas.toFixed(2)}%{when}, so it may be out of date.
        </span>
      )}
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startSync(async () => {
            const r = await syncNow();
            setMessage(r.ok ? null : r.message);
          })
        }
        className="underline underline-offset-4 hover:text-foreground disabled:opacity-60"
      >
        {pending ? "Refreshing…" : "Refresh from Canvas"}
      </button>
      {message && <span role="status">{message}</span>}
    </div>
  );
}
