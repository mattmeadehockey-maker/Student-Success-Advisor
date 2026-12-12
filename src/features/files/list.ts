import "server-only";

/** Everything a student has dropped, in one list: syllabi and transcripts (reviewed on their own pages) and other documents. */

import { eq } from "drizzle-orm";
import { db } from "@/shared/db/client";
import { courses, syllabusDocs, transcriptImports, type StudentFile } from "@/shared/db/schema";
import { listDegreeReports } from "@/features/data/degree/store";
import { listFiles } from "./store";

export type FileItem =
  | {
      type: "syllabus";
      id: string;
      name: string;
      at: number;
      status: string;
      error: string | null;
      course: string | null;
      courseId: string | null;
    }
  | { type: "transcript"; id: string; name: string; at: number; status: string; error: string | null }
  | { type: "progress"; id: string; name: string; at: number; status: string; error: string | null }
  | { type: "file"; id: string; name: string; at: number; file: StudentFile };

export function listAllFiles(studentId: string): FileItem[] {
  const syllabi = db
    .select({
      id: syllabusDocs.id,
      name: syllabusDocs.originalName,
      at: syllabusDocs.uploadedAt,
      status: syllabusDocs.status,
      error: syllabusDocs.error,
      code: courses.code,
      courseId: syllabusDocs.courseId,
    })
    .from(syllabusDocs)
    .leftJoin(courses, eq(courses.id, syllabusDocs.courseId))
    .where(eq(syllabusDocs.studentId, studentId))
    .all()
    .map((d): FileItem => ({
      type: "syllabus",
      id: d.id,
      name: d.name,
      at: d.at.getTime(),
      status: d.status,
      error: d.error,
      course: d.code,
      courseId: d.courseId,
    }));
  const transcripts = db
    .select()
    .from(transcriptImports)
    .where(eq(transcriptImports.studentId, studentId))
    .all()
    .filter((t) => t.fileName)
    .map((t): FileItem => ({
      type: "transcript",
      id: t.id,
      name: t.fileName ?? "Transcript",
      at: t.uploadedAt.getTime(),
      status: t.status,
      error: t.error,
    }));
  const files = listFiles(db, studentId).map((f): FileItem => ({
    type: "file",
    id: f.id,
    name: f.originalName,
    at: f.uploadedAt.getTime(),
    file: f,
  }));
  const reports = listDegreeReports(db, studentId).map((r): FileItem => ({
    type: "progress",
    id: r.id,
    name: r.fileName,
    at: r.uploadedAt.getTime(),
    status: r.status,
    error: r.error,
  }));
  return [...syllabi, ...transcripts, ...reports, ...files].sort((a, b) => b.at - a.at);
}
