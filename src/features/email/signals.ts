/**
 * What the engine knows about a student beyond their settings: their lifecycle stage, admin tags and whether a
 * semester is in progress. Phase 0 returns the neutral answers; the classification phase fills them in.
 */

import type { Db } from "@/shared/db/connection";

export interface StudentSignals {
  stage: string | null;
  tags: string[];
  betweenTerms: boolean;
}

export function loadStudentSignals(_db: Db, _studentId: string, _now: Date): StudentSignals {
  return { stage: null, tags: [], betweenTerms: false };
}
