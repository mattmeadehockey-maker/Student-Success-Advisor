/**
 * The demo intro's one big sentence: what the sample student needs on the one score that decides the at-risk course.
 * Pure. Every number comes from the same functions the course page's "What do I need on…" box uses
 * (`neededForGoal`, `minPercentFor`, `currentGrade`), so the intro and the course page cannot disagree. The sample
 * dates move with today's date, so the sentence handles all three outcomes: reachable, already safe, out of reach.
 */

import { currentGrade, isPassTarget, itemShareOfFinal, minPercentFor, remainingItems } from "@/shared/grades";
import type { CourseGradeInput, GradeItem } from "@/shared/grades";
import { neededForGoal, type NeededResult } from "@/features/courses/lib/what-if";
import { ceilHundredth, formatPercent } from "@/shared/lib/format";

export interface HookCourse {
  code: string;
  live: CourseGradeInput;
  /** The course's goal letter, or null when it has none. */
  goal: string | null;
}

export interface Hook {
  code: string;
  /** The open score the sentence is about (the final exam when there is one). */
  itemId: string;
  itemTitle: string;
  goal: string;
  status: NeededResult["status"];
  /** What the item needs for the goal; null unless the goal is reachable and not already safe. */
  percent: number | null;
  sentence: string;
}

/** The one open score the sentence is about: one titled "final", else the one worth the most of the grade. */
export function pickItem(live: CourseGradeInput, titles: ReadonlyMap<string, string>): GradeItem | null {
  const open = remainingItems(live).filter((i) => i.pointsPossible > 0);
  if (open.length === 0) return null;
  const final = open.find((i) => /final/i.test(titles.get(i.id) ?? ""));
  if (final) return final;
  return [...open].sort((a, b) => itemShareOfFinal(live, b.id) - itemShareOfFinal(live, a.id))[0];
}

/** Rounded up to a tenth, the way the course page shows what an item needs. */
const up = (percent: number) => ceilHundredth(percent).toFixed(2);

function severity(r: NeededResult, goalPercent: number): number {
  if (r.status === "impossible") return 1000 + (goalPercent - r.bestPercent);
  if (r.status === "needed") return r.percent;
  return -1;
}

/** The sentence for one course, or null when it has no goal, no open score or no scale to measure against. */
function hookFor(course: HookCourse, titles: ReadonlyMap<string, string>): { hook: Hook; severity: number } | null {
  const { live, code, goal } = course;
  const scale = live.scale ?? [];
  if (!goal || isPassTarget(goal)) return null;
  const goalPercent = minPercentFor(goal, scale);
  const item = pickItem(live, titles);
  if (goalPercent === null || !item) return null;
  const itemTitle = titles.get(item.id) ?? "the next score";
  const real = currentGrade(live).percent;
  const result = neededForGoal(live, item.id, goalPercent, {}, real);

  let sentence: string;
  let percent: number | null = null;
  if (result.status === "locked") {
    sentence = `You're on track for a ${goal} in ${code}. Even 0% on ${itemTitle} still keeps it.`;
  } else if (result.status === "needed") {
    percent = result.percent;
    sentence = `You need ${up(result.percent)}% on ${itemTitle} to keep a ${goal} in ${code}.`;
  } else {
    // Out of reach: name the best letter below the goal that is still possible, and what it takes.
    const lower = [...scale].filter((e) => e.minPercent < goalPercent).sort((a, b) => b.minPercent - a.minPercent);
    let next: string | null = null;
    for (const e of lower) {
      const r = neededForGoal(live, item.id, e.minPercent, {}, real);
      if (r.status === "impossible") continue;
      next =
        r.status === "locked"
          ? `A ${e.letter} is already safe.`
          : `A ${e.letter} needs ${up(r.percent)}% on ${itemTitle}.`;
      break;
    }
    next ??= `The best you can reach is ${formatPercent(result.bestPercent)} with 100% on ${itemTitle}.`;
    sentence = `A ${goal} is out of reach in ${code}. ${next}`;
  }
  return {
    hook: { code, itemId: item.id, itemTitle, goal, status: result.status, percent, sentence },
    severity: severity(result, goalPercent),
  };
}

/**
 * The hook for the course that should open the demo: the one whose code starts with `prefer` (CHEM 201 in the sample
 * data) when it can be worked out, otherwise whichever course has the worst goal status.
 */
export function buildHook(
  courses: readonly HookCourse[],
  titles: ReadonlyMap<string, string>,
  prefer = "CHEM",
): Hook | null {
  const all = courses.map((c) => hookFor(c, titles)).filter((h): h is NonNullable<typeof h> => h !== null);
  const preferred = all.find((h) => h.hook.code.toUpperCase().startsWith(prefer));
  if (preferred) return preferred.hook;
  return [...all].sort((a, b) => b.severity - a.severity)[0]?.hook ?? null;
}
