/**
 * The grade engine's public face: one course's grade from its categories, weights, drop rules and scores
 * (./engine.ts, ./drop.ts), the letter scale (./scale.ts), the grade over time (./history.ts), what the rest of the
 * work needs (./insights.ts) and the course page's plain-language summary (./narrative.ts). Pure: no database, UI or
 * network. Import from "@/lib/grades".
 */

export * from "./types";
export {
  PASS_TARGET,
  isPassTarget,
  isValidTarget,
  letterFor,
  minPercentFor,
  passingPercentFor,
  targetPercentFor,
} from "./scale";
export { gradeHistory, type GradeEvent, type HistoryPoint } from "./history";
export {
  UNCATEGORIZED_ID,
  computeGrade,
  courseStanding,
  currentGrade,
  isRegular,
  isUngraded,
  itemShareOfFinal,
  projectedFinal,
  remainingItems,
  requiredAverage,
  whatIf,
} from "./engine";
export {
  dropNotes,
  highestReachable,
  lastChange,
  levers,
  paceProjection,
  realisticPlan,
  scoreGoal,
  type DropNote,
  type Lever,
  type PaceResult,
  type RealisticPlan,
  type RealisticStatus,
  type ReachableResult,
  type ScoreGoal,
} from "./insights";
export { pathSummary, type PathSummary, type PathSummaryInput, type PathTone } from "./narrative";
export { goalState, goalText, workingTarget, type GoalState } from "./goal";
