/**
 * Writes a reviewed transcript draft into the past-term tables, in one transaction, and the small limits that
 * keep one account from piling up drafts.
 *
 * One transcript is live per student. Applying a new one replaces the old terms and courses, but carries over
 * what only the student set (a display name, a note, and the choices made when the app and the transcript
 * disagreed) for rows that are still there: the same term and the same course code. A course the student added by
 * hand that the new transcript lacks is kept too, in its semester (made again if the transcript has no such one).
 */

import { and, eq, gt, ne, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { transcriptCourses, transcriptImports, transcriptTerms } from "@/shared/db/schema";
import type { TranscriptDraft } from "./draft";
import { sortTerms } from "./draft";
import { normalizeCode, termKeyOf } from "./terms";

export const MAX_TRANSCRIPT_UPLOADS_PER_DAY = 10;
export const MAX_STORED_TRANSCRIPTS = 20;

export type TranscriptAllowance = { ok: true } | { ok: false; message: string };

export function transcriptAllowance(db: Db, studentId: string, now: Date = new Date()): TranscriptAllowance {
  const count = (since?: Date) =>
    db
      .select({ n: sql<number>`count(*)` })
      .from(transcriptImports)
      .where(
        since
          ? and(eq(transcriptImports.studentId, studentId), gt(transcriptImports.uploadedAt, since))
          : eq(transcriptImports.studentId, studentId),
      )
      .get()?.n ?? 0;
  if (count() >= MAX_STORED_TRANSCRIPTS)
    return { ok: false, message: "You have too many unfinished transcript drafts. Discard some first." };
  if (count(new Date(now.getTime() - 86_400_000)) >= MAX_TRANSCRIPT_UPLOADS_PER_DAY)
    return {
      ok: false,
      message: `That's ${MAX_TRANSCRIPT_UPLOADS_PER_DAY} transcript uploads in the last day. Try again tomorrow.`,
    };
  return { ok: true };
}

/** What identifies a row across two imports of the same transcript. */
function rowKey(termName: string, code: string): string {
  const term = termKeyOf(termName)?.key ?? termName.trim().toLowerCase();
  return `${term}|${normalizeCode(code)}`;
}

export function applyTranscriptDraft(
  db: Db,
  input: { studentId: string; importId: string; draft: TranscriptDraft; now?: Date },
): { terms: number; courses: number } {
  const { studentId, importId, draft } = input;
  const now = input.now ?? new Date();
  return db.transaction((tx) => {
    // What the student set on the transcript that is live now.
    const kept = new Map<
      string,
      Pick<
        typeof transcriptCourses.$inferSelect,
        "displayName" | "notes" | "gradeChoice" | "gradeOverride" | "creditsChoice" | "creditsOverride" | "decidedAt"
      >
    >();
    const old = tx
      .select({ term: transcriptTerms.name, c: transcriptCourses })
      .from(transcriptCourses)
      .innerJoin(transcriptTerms, eq(transcriptTerms.id, transcriptCourses.termId))
      .where(eq(transcriptCourses.studentId, studentId))
      .all();
    for (const { term, c } of old) {
      kept.set(rowKey(term, c.code), {
        displayName: c.displayName,
        notes: c.notes,
        gradeChoice: c.gradeChoice,
        gradeOverride: c.gradeOverride,
        creditsChoice: c.creditsChoice,
        creditsOverride: c.creditsOverride,
        decidedAt: c.decidedAt,
      });
    }
    // Where the student dragged each semester, to put back on the same semesters.
    const positions = new Map<string, number>();
    for (const t of tx.select().from(transcriptTerms).where(eq(transcriptTerms.studentId, studentId)).all())
      if (t.position !== null) positions.set(t.termKey ?? t.name.trim().toLowerCase(), t.position);
    // Courses typed in by hand, to put back if the new transcript doesn't have them.
    const handAdded = old.filter(({ c }) => c.manual);
    // Replace the old transcript (its terms and courses go with it).
    tx.delete(transcriptImports)
      .where(
        and(
          eq(transcriptImports.studentId, studentId),
          eq(transcriptImports.status, "applied"),
          ne(transcriptImports.id, importId),
        ),
      )
      .run();
    tx.delete(transcriptTerms)
      .where(and(eq(transcriptTerms.studentId, studentId), eq(transcriptTerms.importId, importId)))
      .run();

    let courseCount = 0;
    const terms = sortTerms(draft.terms);
    const termIds = new Map<string, string>();
    const seen = new Set<string>();
    for (const t of terms) {
      const key = termKeyOf(t.name);
      const term = tx
        .insert(transcriptTerms)
        .values({
          studentId,
          importId,
          name: t.name,
          termKey: key?.key ?? null,
          sortKey: key?.sort ?? 0,
          position: positions.get(key?.key ?? t.name.trim().toLowerCase()) ?? null,
          statedPeriod: t.statedPeriod,
          statedCumulative: t.statedCumulative,
        })
        .returning({ id: transcriptTerms.id })
        .get();
      termIds.set(key?.key ?? t.name.trim().toLowerCase(), term.id);
      t.courses.forEach((c, position) => {
        const carried = kept.get(rowKey(t.name, c.code));
        tx.insert(transcriptCourses)
          .values({
            studentId,
            termId: term.id,
            code: c.code,
            title: c.title,
            displayName: carried?.displayName ?? null,
            notes: carried?.notes ?? null,
            grade: c.grade,
            gradeType: c.gradeType,
            creditsAttempted: c.creditsAttempted,
            creditsEarned: c.creditsEarned,
            gradePoints: c.gradePoints,
            position,
            sourceLine: c.sourceLine,
            gradeChoice: carried?.gradeChoice ?? null,
            gradeOverride: carried?.gradeOverride ?? null,
            creditsChoice: carried?.creditsChoice ?? null,
            creditsOverride: carried?.creditsOverride ?? null,
            decidedAt: carried?.decidedAt ?? null,
          })
          .run();
        seen.add(rowKey(t.name, c.code));
        courseCount++;
      });
    }
    for (const { term: termName, c } of handAdded) {
      if (seen.has(rowKey(termName, c.code))) continue;
      const key = termKeyOf(termName);
      const mapKey = key?.key ?? termName.trim().toLowerCase();
      let termId = termIds.get(mapKey);
      if (!termId) {
        termId = tx
          .insert(transcriptTerms)
          .values({
            studentId,
            importId,
            name: termName,
            termKey: key?.key ?? null,
            sortKey: key?.sort ?? 0,
            position: positions.get(mapKey) ?? null,
          })
          .returning({ id: transcriptTerms.id })
          .get().id;
        termIds.set(mapKey, termId);
      }
      tx.insert(transcriptCourses)
        .values({
          studentId,
          termId,
          code: c.code,
          title: c.title,
          displayName: c.displayName,
          notes: c.notes,
          manual: true,
          grade: c.grade,
          gradeType: c.gradeType,
          creditsAttempted: c.creditsAttempted,
          creditsEarned: c.creditsEarned,
          gradePoints: c.gradePoints,
          position: 1000 + courseCount,
          sourceLine: c.sourceLine,
          gradeChoice: c.gradeChoice,
          gradeOverride: c.gradeOverride,
          creditsChoice: c.creditsChoice,
          creditsOverride: c.creditsOverride,
          decidedAt: c.decidedAt,
        })
        .run();
      courseCount++;
    }
    tx.update(transcriptImports)
      .set({ status: "applied", appliedAt: now, program: draft.program, error: null })
      .where(and(eq(transcriptImports.id, importId), eq(transcriptImports.studentId, studentId)))
      .run();
    return { terms: terms.length, courses: courseCount };
  });
}
