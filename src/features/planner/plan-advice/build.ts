/**
 * The engine's front door: the student's data in, a ranked plan out. Template sentences only; the writing layer
 * (Phase 6) may reword them but never changes what is recommended, when, or which numbers back it.
 */

import { applyEarlyMode } from "./early";
import { classTargets, examPrepDates, monthRecipes, semesterRecipes, weekRecipes } from "./recipes";
import { rankCandidates } from "./rank";
import { computeSignals, type PlanInputs, type Signals } from "./signals";
import type { PlanResult } from "./types";

export interface BuiltPlan extends PlanResult {
  signals: Signals;
}

export function buildPlan(inputs: PlanInputs, skipKeys: ReadonlySet<string> = new Set()): BuiltPlan {
  const signals = computeSignals(inputs);
  const opts = { today: inputs.today, skipKeys };

  // Early in the semester (or with few grades) thin patterns are swapped for last semester's and the syllabus.
  const { lists } = applyEarlyMode(inputs, signals, {
    week: weekRecipes(inputs, signals),
    month: monthRecipes(inputs, signals),
    semester: semesterRecipes(inputs, signals),
  });
  const week = rankCandidates(lists.week, "week", opts);
  const taken = {
    takenItems: new Set(week.flatMap((c) => (c.itemId ? [c.itemId] : []))),
    takenKeys: new Set(week.map((c) => c.key)),
  };
  const month = rankCandidates(lists.month, "month", { ...opts, ...taken });
  const semester = rankCandidates(lists.semester, "semester", opts);

  return {
    week,
    month,
    semester,
    examPrep: examPrepDates(inputs, signals),
    classTargets: classTargets(inputs, signals),
    focus: week.length > 0 ? `This week, ${week[0].focus}.` : null,
    signals,
  };
}
