/**
 * Shared syllabus setups: when a student confirms a syllabus and ticks "Let classmates start from this setup", the
 * grading setup (categories, weights, drops, scale) is kept under institution + course code + term. A classmate who
 * uploads the same section sees it on the review screen and can fill their draft from it; they still review before
 * anything is saved. Only the setup is kept: no PDF, scores, names, assignments, dates or student id. No Next imports.
 */

import { eq, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { sharedSyllabi } from "@/shared/db/schema";
import { isForAudience, studentAudience } from "@/shared/knowledge/store";
import type { SyllabusDraft } from "./draft";
import { codeKey, setupOf, SetupSchema, termKey, type SharedOffer } from "./shared-setup-apply";

/** Keeps a confirmed draft's setup for classmates. Needs the student's school and a code and term; else does nothing. */
export function shareSetup(db: Db, studentId: string, draft: SyllabusDraft): boolean {
  const aud = studentAudience(db, studentId);
  const school = aud.school;
  const code = codeKey(draft.course.code);
  const term = termKey(draft.course.term);
  const setup = setupOf(draft);
  if (!school || !code || !term || setup.categories.length === 0) return false;
  const json = JSON.stringify(setup);
  const have = db
    .select()
    .from(sharedSyllabi)
    .where(sql`${sharedSyllabi.codeKey} = ${code} and ${sharedSyllabi.termKey} = ${term}`)
    .all()
    .find((r) => isForAudience(r, aud));
  if (!have) {
    db.insert(sharedSyllabi)
      .values({ institutionId: aud.institutionId, school, codeKey: code, termKey: term, setupJson: json })
      .run();
  } else if (have.setupJson === json) {
    db.update(sharedSyllabi)
      .set({ confirmedCount: have.confirmedCount + 1, updatedAt: new Date() })
      .where(eq(sharedSyllabi.id, have.id))
      .run();
  } else {
    // A different reading of the same section: the latest confirmed one wins, and the count starts again.
    db.update(sharedSyllabi)
      .set({ setupJson: json, confirmedCount: 1, updatedAt: new Date() })
      .where(eq(sharedSyllabi.id, have.id))
      .run();
  }
  return true;
}

/** The setup classmates shared for this draft's institution, code and term, if any. */
export function offerFor(db: Db, studentId: string, draft: SyllabusDraft): SharedOffer | null {
  const aud = studentAudience(db, studentId);
  const school = aud.school;
  const code = codeKey(draft.course.code);
  const term = termKey(draft.course.term);
  if (!school || !code || !term) return null;
  const rows = db
    .select()
    .from(sharedSyllabi)
    .where(sql`${sharedSyllabi.codeKey} = ${code} and ${sharedSyllabi.termKey} = ${term}`)
    .all();
  const row = rows.find((r) => isForAudience(r, aud));
  if (!row) return null;
  try {
    return { setup: SetupSchema.parse(JSON.parse(row.setupJson)), confirmed: row.confirmedCount };
  } catch {
    return null;
  }
}
