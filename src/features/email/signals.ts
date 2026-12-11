/**
 * What the engine knows about a student beyond their settings: lifecycle stage, admin tags and whether a semester
 * is in progress (src/features/email/segments.ts, tags.ts).
 */

import type { Db } from "@/shared/db/connection";
import { getSegment, type Segment } from "./segments";
import { listTags } from "./tags";

export interface StudentSignals {
  stage: string | null;
  tags: string[];
  betweenTerms: boolean;
  engagement: number;
  segment: Segment;
}

export function loadStudentSignals(db: Db, studentId: string, now: Date): StudentSignals {
  const seg = getSegment(db, studentId, now);
  return {
    stage: seg.stage,
    tags: listTags(db, studentId),
    betweenTerms: seg.betweenTerms,
    engagement: seg.engagement,
    segment: seg,
  };
}
