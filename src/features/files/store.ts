/**
 * The Files page's data: a student's other documents (policies, handbooks, requirements), each indexed as that student's
 * own passages so only their Advisor can search them. No Next imports, so tests run it on an in-memory database.
 */

import { and, asc, desc, eq, isNull } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { knowledgeChunks, studentFiles, type StudentFile } from "@/shared/db/schema";
import { passagesFor } from "@/shared/knowledge/sources";
import { writeSource } from "@/shared/knowledge/store";

export type FileKind = StudentFile["kind"];

export const MAX_FILES = 40;
export const MAX_FILES_PER_DAY = 25;

/** Makes the file's text searchable by its owner's Advisor (replaces what was indexed before). */
export function indexFileText(db: Db, studentId: string, file: Pick<StudentFile, "id" | "originalName">, text: string) {
  const title = file.originalName.replace(/\.pdf$/i, "");
  return writeSource(
    db,
    studentId,
    passagesFor({ kind: "file", sourceId: file.id, title, href: `/files/${file.id}/pdf` }, text),
  );
}

export function dropFileText(db: Db, studentId: string, fileId: string): void {
  db.delete(knowledgeChunks)
    .where(
      and(
        eq(knowledgeChunks.studentId, studentId),
        eq(knowledgeChunks.kind, "file"),
        eq(knowledgeChunks.sourceId, fileId),
      ),
    )
    .run();
}

export function addStudentFile(
  db: Db,
  studentId: string,
  input: { id: string; filePath: string; originalName: string; kind: FileKind; text: string },
): StudentFile {
  const status = input.text ? "ready" : "needs_ocr";
  const row = db
    .insert(studentFiles)
    .values({
      id: input.id,
      studentId,
      filePath: input.filePath,
      originalName: input.originalName,
      kind: input.kind,
      status,
      textChars: input.text.length,
    })
    .returning()
    .get();
  if (input.text) indexFileText(db, studentId, row, input.text);
  return row;
}

export function ownedFile(db: Db, studentId: string, id: string): StudentFile | undefined {
  return db
    .select()
    .from(studentFiles)
    .where(and(eq(studentFiles.id, id), eq(studentFiles.studentId, studentId)))
    .get();
}

export function listFiles(db: Db, studentId: string): StudentFile[] {
  return db
    .select()
    .from(studentFiles)
    .where(eq(studentFiles.studentId, studentId))
    .orderBy(desc(studentFiles.uploadedAt))
    .all();
}

export function removeStudentFile(db: Db, studentId: string, id: string): StudentFile | undefined {
  const file = ownedFile(db, studentId, id);
  if (!file) return undefined;
  db.delete(studentFiles).where(eq(studentFiles.id, id)).run();
  dropFileText(db, studentId, id);
  return file;
}

/** How many files this student has added in the last day (for the daily cap) and in all (for the stored cap). */
export function fileCounts(db: Db, studentId: string, now = Date.now()): { today: number; stored: number } {
  const all = listFiles(db, studentId);
  return { today: all.filter((f) => f.uploadedAt.getTime() > now - 86_400_000).length, stored: all.length };
}

/** Files students marked shareable that nobody has added to the school library yet (for the admin queue). */
export function promotableFiles(db: Db, limit = 100): StudentFile[] {
  return db
    .select()
    .from(studentFiles)
    .where(
      and(
        eq(studentFiles.shareable, true),
        isNull(studentFiles.promotedLibraryDocId),
        eq(studentFiles.status, "ready"),
      ),
    )
    .orderBy(desc(studentFiles.uploadedAt))
    .limit(limit)
    .all();
}

/** A file's text as indexed (used when a scanned file's AI reading is all there is). Passages overlap a little, so lines repeat. */
export function indexedFileText(db: Db, studentId: string, fileId: string): string {
  return db
    .select({ t: knowledgeChunks.text })
    .from(knowledgeChunks)
    .where(
      and(
        eq(knowledgeChunks.studentId, studentId),
        eq(knowledgeChunks.kind, "file"),
        eq(knowledgeChunks.sourceId, fileId),
      ),
    )
    .orderBy(asc(knowledgeChunks.position))
    .all()
    .map((r) => r.t)
    .join("\n\n");
}

/** Whether the student has dropped anything at all (a syllabus, a transcript or another document); the menu's "new" dot hides after. */
export function hasAnyFile(db: Db, studentId: string): boolean {
  const q = (table: string) =>
    db.$client.prepare(`SELECT 1 FROM ${table} WHERE student_id = ? LIMIT 1`).get(studentId) !== undefined;
  return q("student_files") || q("syllabus_docs") || q("transcript_imports");
}
