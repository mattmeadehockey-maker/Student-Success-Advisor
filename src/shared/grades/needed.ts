/**
 * What one coming item has to score for the course to finish at a target percent. Everything else still ungraded is
 * assumed to go the way the course is going now (the current grade, or the target when nothing is graded yet), so the
 * answer is "about X% on this one", not a promise. Pure, like the rest of the engine.
 */

import { computeGrade, currentGrade, isRegular, isUngraded } from "./engine";
import type { CourseGradeInput, ScoreOverrides } from "./types";

export type NeededOnItem =
  | { kind: "none" }
  /** The target is met even with 0% on this item. */
  | { kind: "safe" }
  | { kind: "needs"; percent: number }
  /** More than 100% would be needed. */
  | { kind: "out"; percent: number };

export function neededOnItem(input: CourseGradeInput, itemId: string, targetPercent: number): NeededOnItem {
  const item = input.items.find((i) => i.id === itemId);
  if (!item || !isUngraded(item) || !isRegular(item) || item.pointsPossible <= 0) return { kind: "none" };
  const pace = currentGrade(input).percent ?? targetPercent;
  const others = input.items.filter((i) => i.id !== itemId && isUngraded(i) && isRegular(i));
  const finalAt = (pct: number): number => {
    const overrides: ScoreOverrides = { [itemId]: (pct / 100) * item.pointsPossible };
    for (const o of others) overrides[o.id] = (pace / 100) * o.pointsPossible;
    return computeGrade(input, "zero", overrides).percent ?? 0;
  };
  const EPS = 1e-9;
  if (finalAt(0) >= targetPercent - EPS) return { kind: "safe" };
  if (finalAt(100) < targetPercent - EPS) {
    let hi = 100;
    while (hi < 1000 && finalAt(hi) < targetPercent - EPS) hi *= 2;
    if (finalAt(hi) < targetPercent - EPS) return { kind: "out", percent: Infinity };
    let lo = 100;
    for (let i = 0; i < 50; i++) {
      const mid = (lo + hi) / 2;
      if (finalAt(mid) >= targetPercent - EPS) hi = mid;
      else lo = mid;
    }
    return { kind: "out", percent: hi };
  }
  let lo = 0;
  let hi = 100;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (finalAt(mid) >= targetPercent - EPS) hi = mid;
    else lo = mid;
  }
  return { kind: "needs", percent: hi };
}
