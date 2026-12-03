/**
 * Plain-language summary of a course's path to its target grade.
 * Pure: takes the engine's results, returns strings. No formatting of dates or
 * names beyond what is passed in.
 */

import type { PaceResult, RealisticPlan, ReachableResult } from "./insights";
import { isPassTarget } from "./scale";
import type { RequiredAverageResult } from "./types";

export interface PathSummaryInput {
  currentPercent: number | null;
  currentLetter: string | null;
  targetLetter: string;
  required: RequiredAverageResult;
  pace: PaceResult;
  plan: RealisticPlan;
  reachable: ReachableResult;
}

export type PathTone = "good" | "watch" | "risk" | "neutral";

export interface PathSummary {
  /** The one sentence that answers "where do I stand and what do I need?". */
  headline: string;
  /** Optional second sentence: how hard that is, and where the effort goes. */
  detail: string | null;
  /** A few words for small spaces, such as a course card. */
  short: string;
  tone: PathTone;
}

const one = (n: number) => n.toFixed(1);
/** Needed scores round up: 97.2 means "at least 98" in whole percents. */
const need = (n: number) => `${Math.ceil(n - 1e-9)}%`;
const items = (n: number) => `${n} ${n === 1 ? "item" : "items"}`;

/** Points above the current average that count as a modest step up rather than a stretch. */
const MODEST_GAP = 3;

export function pathSummary(i: PathSummaryInput): PathSummary {
  const { required } = i;
  // "A is locked in" / "Passing is locked in"; "finish with A" / "finish with a passing grade".
  const pass = isPassTarget(i.targetLetter);
  const targetLetter = pass ? "a passing grade" : i.targetLetter;
  const Target = pass ? "Passing" : i.targetLetter;
  const left = required.remainingItemIds.length;

  if (i.currentPercent === null) {
    return {
      headline: "No grades yet.",
      detail: `Once something is graded, this shows what you need to finish with ${targetLetter}.`,
      short: "Nothing graded yet",
      tone: "neutral",
    };
  }
  const now = `${one(i.currentPercent)}%${i.currentLetter ? ` (${i.currentLetter})` : ""}`;

  if (required.status === "locked") {
    return {
      headline: `${Target} is locked in.`,
      detail:
        left === 0
          ? `Your final grade is ${now}.`
          : `Even 0% on the ${items(left)} left finishes at ${one(required.floorPercent ?? i.currentPercent)}%.`,
      short: `${Target} is locked in`,
      tone: "good",
    };
  }

  if (required.status === "impossible") {
    if (left === 0) {
      return {
        headline: `Final grade ${now}, short of ${targetLetter}.`,
        detail: null,
        short: `Finished below ${pass ? "passing" : i.targetLetter}`,
        tone: "risk",
      };
    }
    const r = i.reachable;
    const best =
      r.letter && r.requiredPercent !== null
        ? ` The highest letter still possible is ${r.letter}, which takes about ${need(r.requiredPercent)} on the rest.`
        : "";
    return {
      headline: `${Target} is out of reach.`,
      detail: `Even 100% on everything left finishes at ${one(required.ceilingPercent ?? 0)}%.${best}`,
      short: r.letter ? `${Target} is out of reach; best is ${r.letter}` : `${Target} is out of reach`,
      tone: "risk",
    };
  }

  const req = required.requiredPercent ?? 0;
  const gap = req - i.currentPercent;
  const headline = `You're at ${now}. To finish with ${targetLetter} you need about ${need(req)} on the ${items(left)} left.`;

  if (gap <= 1e-9) {
    return {
      headline,
      detail: "That's at or below your average so far, so you're on track.",
      short: `On track: need ${need(req)} on the ${items(left)} left`,
      tone: "good",
    };
  }

  const how = `That's ${one(gap)} points above your average so far, ${gap <= MODEST_GAP ? "a modest step up" : "a real stretch"}.`;
  const { plan } = i;
  let where = "";
  if (plan.status === "needs-focus" && plan.focusCategoryName && plan.focusPercent !== null) {
    where = ` Keep your usual averages elsewhere and it comes down to ${plan.focusCategoryName}: about ${need(plan.focusPercent)}.`;
  } else if (plan.status === "stretch") {
    where = " Your usual averages won't get there on their own, so you'll need to beat them across the board.";
  }
  return {
    headline,
    detail: `${how}${where}`,
    short: `Need ${need(req)} on the ${items(left)} left`,
    tone: gap <= MODEST_GAP ? "watch" : "risk",
  };
}
