/**
 * Per-assignment what-if for a course. Pure: builds on the grade engine so drops, extra credit and weights all agree
 * with the real grade. Percent values are 0–100.
 */

import { computeGrade, isRegular, itemShareOfFinal, letterFor, remainingItems } from "@/shared/grades";
import type { CourseGradeInput, GradeItem, ScoreOverrides } from "@/shared/grades";
import { kindOfWork, type WorkKind } from "@/shared/stats/kind-of-work";

/** Fewest graded items of one kind before its average counts as "usual". */
export const MIN_USUAL_SAMPLES = 2;

export interface WhatIfRow {
  id: string;
  categoryName: string;
  kind: WorkKind;
  pointsPossible: number;
  /** Share of the final grade this item is worth (0–100). */
  share: number;
  /** The student's usual score on this kind of work, or null when there is nothing to base it on. */
  usualPercent: number | null;
  /** Where `usualPercent` comes from. */
  usualSource: "kind" | "course" | "none";
}

export interface WhatIfModel {
  /** Final grade if every remaining item scored 0 (the points already locked in). */
  earnedPercent: number;
  /** Share of the final grade still open (0–100). */
  remainingShare: number;
  rows: WhatIfRow[];
}

/** Percent scored on one graded, regular item, or null if it has no score. */
function percentOf(item: GradeItem): number | null {
  if (item.status === "excused" || item.score === null || item.score === undefined) return null;
  if (!isRegular(item) || item.pointsPossible <= 0) return null;
  return (item.score / item.pointsPossible) * 100;
}

export function buildWhatIf(input: CourseGradeInput, currentPercent: number | null): WhatIfModel {
  const kindByCategory = new Map(input.categories.map((c) => [c.id, kindOfWork(c.name)]));
  const nameByCategory = new Map(input.categories.map((c) => [c.id, c.name]));
  const kindOf = (item: GradeItem): WorkKind =>
    item.categoryId ? (kindByCategory.get(item.categoryId) ?? "other") : "other";

  const samples = new Map<WorkKind, number[]>();
  for (const item of input.items) {
    const pct = percentOf(item);
    if (pct === null) continue;
    const kind = kindOf(item);
    samples.set(kind, [...(samples.get(kind) ?? []), pct]);
  }

  const rows: WhatIfRow[] = remainingItems(input).map((item) => {
    const kind = kindOf(item);
    const list = samples.get(kind) ?? [];
    let usualPercent: number | null = null;
    let usualSource: WhatIfRow["usualSource"] = "none";
    if (list.length >= MIN_USUAL_SAMPLES) {
      usualPercent = list.reduce((s, v) => s + v, 0) / list.length;
      usualSource = "kind";
    } else if (currentPercent !== null) {
      usualPercent = currentPercent;
      usualSource = "course";
    }
    return {
      id: item.id,
      categoryName: (item.categoryId && nameByCategory.get(item.categoryId)) || "Uncategorized",
      kind,
      pointsPossible: item.pointsPossible,
      share: itemShareOfFinal(input, item.id),
      usualPercent,
      usualSource,
    };
  });

  return {
    earnedPercent: computeGrade(input, "zero").percent ?? 0,
    remainingShare: rows.reduce((s, r) => s + r.share, 0),
    rows,
  };
}

function overridesFor(input: CourseGradeInput, scores: Record<string, number>): ScoreOverrides {
  const out: ScoreOverrides = {};
  for (const item of remainingItems(input)) {
    const pct = scores[item.id];
    if (pct !== undefined) out[item.id] = (pct / 100) * item.pointsPossible;
  }
  return out;
}

/** Final grade when each remaining item scores the given percent (items not listed count as 0). */
export function projectFinal(input: CourseGradeInput, scores: Record<string, number>): number {
  return computeGrade(input, "zero", overridesFor(input, scores)).percent ?? 0;
}

/**
 * The percent this one item needs to reach `goal`, holding every other remaining item at `scores`.
 * Returns 0 when already reached, null when even 1000% on it is not enough.
 */
export function neededOn(
  input: CourseGradeInput,
  itemId: string,
  scores: Record<string, number>,
  goal: number,
): number | null {
  const at = (pct: number) => projectFinal(input, { ...scores, [itemId]: pct });
  if (at(0) >= goal - 1e-9) return 0;
  if (at(1000) < goal - 1e-9) return null;
  let lo = 0;
  let hi = 1000;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (at(mid) >= goal - 1e-9) hi = mid;
    else lo = mid;
  }
  return hi;
}

/** Every remaining item at its usual score (falls back to 0 when unknown). */
export function usualScores(model: WhatIfModel): Record<string, number> {
  return Object.fromEntries(model.rows.map((r) => [r.id, r.usualPercent ?? 0]));
}

// ---------------------------------------------------------------------------
// The "What if" tab: a sandbox where any score, graded or not, can be changed. Nothing here touches the real grade.
// ---------------------------------------------------------------------------

/** Pretend scores as a percent (0 to MAX_EDIT_PERCENT), keyed by item id. Graded and ungraded items alike. */
export type ScenarioEdits = Record<string, number>;

/** Highest percent a pretend score may take (extra credit can go past 100). */
export const MAX_EDIT_PERCENT = 200;

const clampPercent = (n: number) => Math.min(MAX_EDIT_PERCENT, Math.max(0, n));
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Items a pretend score can be put on: not excused, and worth points. */
export function editableItems(input: CourseGradeInput): GradeItem[] {
  return input.items.filter((i) => i.status !== "excused" && i.pointsPossible > 0);
}

/** The edits as points, for the grade engine. Unknown or excused items are ignored. */
export function editOverrides(input: CourseGradeInput, edits: ScenarioEdits): ScoreOverrides {
  const out: ScoreOverrides = {};
  for (const item of editableItems(input)) {
    const pct = edits[item.id];
    if (pct !== undefined && Number.isFinite(pct)) out[item.id] = (clampPercent(pct) / 100) * item.pointsPossible;
  }
  return out;
}

export interface GradeFigure {
  percent: number | null;
  letter: string | null;
}

export interface Comparison {
  before: GradeFigure;
  after: GradeFigure;
  /** After minus before, in percentage points; null when either side has no grade. */
  percentChange: number | null;
}

/**
 * The real grade next to the what-if grade. Both count graded work plus whatever the scenario fills in, the way the
 * course page's "current" grade does, so with no edits the two are identical.
 */
export function compareScenario(input: CourseGradeInput, edits: ScenarioEdits): Comparison {
  const before = computeGrade(input, "exclude");
  const after = computeGrade(input, "exclude", editOverrides(input, edits));
  return {
    before: { percent: before.percent, letter: before.letter },
    after: { percent: after.percent, letter: after.letter },
    percentChange: before.percent === null || after.percent === null ? null : after.percent - before.percent,
  };
}

/** GPA points a letter is worth, or null when the letter isn't on the scale. */
export function gpaDelta(before: string | null, after: string | null, points: Record<string, number>): number | null {
  if (!before || !after) return null;
  const a = points[before];
  const b = points[after];
  return a === undefined || b === undefined ? null : b - a;
}

export type NeededResult =
  /** Already reached even with 0% on the item. */
  | { status: "locked"; bestPercent: number; bestLetter: string | null }
  /** Reachable: the item needs `percent` (0 to 100). */
  | { status: "needed"; percent: number; bestPercent: number; bestLetter: string | null }
  /** Out of reach even at 100% on the item. */
  | { status: "impossible"; bestPercent: number; bestLetter: string | null };

/** The input with the scenario's graded edits baked in as real scores, so the solver sees them. */
function withGradedEdits(input: CourseGradeInput, edits: ScenarioEdits): CourseGradeInput {
  const points = editOverrides(input, edits);
  return {
    ...input,
    items: input.items.map((i) => (points[i.id] !== undefined && isGraded(i) ? { ...i, score: points[i.id] } : i)),
  };
}

const isGraded = (i: GradeItem) => i.score !== null && i.score !== undefined;

/**
 * "What do I need on this item for this grade?" Every other item still to come is held at its pretend score, else at
 * the student's usual score. Graded edits count. `goalPercent` is the lowest percent that earns the letter.
 */
export function neededForGoal(
  input: CourseGradeInput,
  itemId: string,
  goalPercent: number,
  edits: ScenarioEdits,
  currentPercent: number | null,
): NeededResult {
  const base = withGradedEdits(input, edits);
  const model = buildWhatIf(base, currentPercent);
  const held: Record<string, number> = { ...usualScores(model) };
  for (const [id, pct] of Object.entries(edits)) if (remainingItems(base).some((i) => i.id === id)) held[id] = pct;
  const scale = input.scale;
  const at100 = projectFinal(base, { ...held, [itemId]: 100 });
  const best = { bestPercent: at100, bestLetter: scale ? letterFor(at100, scale) : null };
  const need = neededOn(base, itemId, held, goalPercent);
  if (need === 0) return { status: "locked", ...best };
  if (need === null || need > 100 + 1e-9) return { status: "impossible", ...best };
  return { status: "needed", percent: need, ...best };
}

export type Preset = "usual" | "perfect" | "seventy" | "skip-next";

export const PRESETS: { id: Preset; label: string }[] = [
  { id: "usual", label: "Everything left at my usual" },
  { id: "perfect", label: "Everything left at 100%" },
  { id: "seventy", label: "Everything left at 70%" },
  { id: "skip-next", label: "Skip the next one (0%)" },
];

/**
 * One tap fills every item still to come. Graded scores are never touched by a preset. `dueOrder` lists the
 * remaining item ids soonest first, for "skip the next one".
 */
export function presetEdits(
  input: CourseGradeInput,
  preset: Preset,
  currentPercent: number | null,
  dueOrder: readonly string[] = [],
): ScenarioEdits {
  const model = buildWhatIf(input, currentPercent);
  const usual = usualScores(model);
  const ids = model.rows.map((r) => r.id);
  const first = dueOrder.find((id) => ids.includes(id)) ?? ids[0];
  const pick = (id: string): number => {
    if (preset === "perfect") return 100;
    if (preset === "seventy") return 70;
    if (preset === "skip-next") return id === first ? 0 : (usual[id] ?? 0);
    return usual[id] ?? 0;
  };
  return Object.fromEntries(ids.map((id) => [id, round1(pick(id))]));
}

/** The scenario as text for the address bar: "id:percent,id:percent". Empty when there are no edits. */
export function encodeScenario(edits: ScenarioEdits): string {
  return Object.entries(edits)
    .filter(([, v]) => Number.isFinite(v))
    .map(([id, v]) => `${id}:${round1(clampPercent(v))}`)
    .join(",");
}

/** Reads a scenario from the address bar. Anything that isn't a known item with a sensible number is dropped. */
export function decodeScenario(text: string | null | undefined, input: CourseGradeInput): ScenarioEdits {
  if (!text || text.length > 4000) return {};
  const known = new Set(editableItems(input).map((i) => i.id));
  const out: ScenarioEdits = {};
  for (const part of text.split(",")) {
    const at = part.lastIndexOf(":");
    if (at < 1) continue;
    const id = part.slice(0, at);
    const n = Number(part.slice(at + 1));
    if (known.has(id) && Number.isFinite(n)) out[id] = round1(clampPercent(n));
  }
  return out;
}
