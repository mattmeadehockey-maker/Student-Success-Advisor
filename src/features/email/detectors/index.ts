/** Every email detector, in no particular order (the policy ranks them). */

import type { Detector } from "../types";
import { deadlineDetector, gradeMovedDetector } from "./academic";
import { semesterRecapDetector, semesterStartDetector, winbackDetector } from "./checkins";
import { recapDetector } from "./recap";
import { canvasBrokenDetector, syllabusReviewDetector } from "./service";
import { setupNudgeDetector, welcomeDetector } from "./setup";

export const ALL_DETECTORS: Detector[] = [
  recapDetector,
  welcomeDetector,
  setupNudgeDetector,
  canvasBrokenDetector,
  syllabusReviewDetector,
  deadlineDetector,
  gradeMovedDetector,
  winbackDetector,
  semesterStartDetector,
  semesterRecapDetector,
];
