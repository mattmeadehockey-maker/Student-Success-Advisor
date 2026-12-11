import "server-only";

/**
 * Makes sure the Advisor's search index is current for this student before a question is answered: rebuilds the
 * changed passages (local and quick) and reads any syllabus PDF that has not been read yet (once per file).
 */

import { and, eq, ne } from "drizzle-orm";
import { readUpload } from "@/features/courses/syllabus/uploads";
import { db } from "@/shared/db/client";
import { courses, knowledgeChunks, syllabusDocs, type Student } from "@/shared/db/schema";
import { courseLabel } from "@/shared/lib/course-name";
import { pdfText } from "@/shared/knowledge/pdf-text";
import { indexSyllabusText, refreshStudentIndex } from "@/shared/knowledge/sources";
import { embedderFor, embedModel } from "@/shared/knowledge/embedder";
import { dropMissing, embedMissing } from "@/shared/knowledge/store";
import { GeminiApiError } from "@/shared/gemini/client";
import { logHealth } from "@/shared/health/log";

// Files already tried this run (a scanned PDF has no text; don't re-read it on every question).
const g = globalThis as unknown as { __syllabusTried?: Set<string> };
const tried = (g.__syllabusTried ??= new Set<string>());

/**
 * `openChat`: the chat being asked in, left out of the search (its messages go to the model directly). With an
 * `apiKey`, passages that have no vector yet (the student's, then the school library's) are embedded too, a few
 * hundred at a time; a failure there only means this question is searched by keyword alone.
 */
export async function ensureIndex(student: Student, openChat?: string | null, apiKey?: string): Promise<void> {
  await refreshText(student, openChat);
  if (!apiKey) return;
  try {
    const embed = embedderFor(apiKey);
    await embedMissing(db, student.id, embed, embedModel());
    await embedMissing(db, null, embed, embedModel(), 200);
  } catch (e) {
    // Searched by keyword until the next question tries again; logged so a lasting failure shows on the Admin page.
    const detail =
      e instanceof GeminiApiError ? `status ${e.status}` : e instanceof Error ? e.message.slice(0, 120) : null;
    logHealth(db, { kind: "ai", ok: false, source: "embed", detail });
  }
}

async function refreshText(student: Student, openChat?: string | null): Promise<void> {
  try {
    refreshStudentIndex(db, student.id, {
      timeZone: student.timezone,
      journal: student.advisorUsesJournal,
      openChat,
    });

    const docs = db
      .select()
      .from(syllabusDocs)
      .where(and(eq(syllabusDocs.studentId, student.id), ne(syllabusDocs.status, "failed")))
      .all();
    const have = new Set(
      db
        .select({ s: knowledgeChunks.sourceId })
        .from(knowledgeChunks)
        .where(and(eq(knowledgeChunks.studentId, student.id), eq(knowledgeChunks.kind, "syllabus")))
        .all()
        .map((r) => r.s),
    );
    for (const doc of docs) {
      if (have.has(doc.id) || tried.has(doc.id)) continue;
      tried.add(doc.id);
      try {
        const text = await pdfText(await readUpload(student.id, doc.filePath));
        if (!text) continue;
        const course = doc.courseId ? db.select().from(courses).where(eq(courses.id, doc.courseId)).get() : null;
        indexSyllabusText(
          db,
          student.id,
          { id: doc.id, courseId: doc.courseId, courseLabel: course ? courseLabel(course) : doc.originalName },
          text,
        );
      } catch {
        // A missing or unreadable file just stays unindexed.
      }
    }
    dropMissing(
      db,
      student.id,
      "syllabus",
      docs.map((d) => d.id),
    );
  } catch {
    // The index is a help, never a reason for a question to fail.
  }
}
