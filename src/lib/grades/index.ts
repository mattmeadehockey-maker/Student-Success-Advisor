export * from "./types";
export {
  DEFAULT_GRADE_SCALE,
  FALLBACK_PASSING_PERCENT,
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
  WATCH_MARGIN,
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
