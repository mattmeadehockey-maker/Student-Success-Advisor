/**
 * Where uploaded syllabus PDFs live: data/uploads/<studentId>/<docId>.pdf. Every read, write and delete names
 * the student, and a path outside that student's own folder is refused, so a path bug (or a bad stored value)
 * can't reach another account's files. Files saved before accounts existed sit directly in data/uploads;
 * they are still readable, because the document row that points at them is already scoped to its owner.
 */

import fs from "node:fs/promises";
import path from "node:path";

export const UPLOAD_DIR = "data/uploads";

const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

function rootDir(root?: string): string {
  return path.resolve(/*turbopackIgnore: true*/ root ?? process.cwd());
}

/** The absolute file for a stored relative path, or an error if it isn't inside the student's folder. */
export function resolveUpload(studentId: string, relativePath: string, root?: string): string {
  if (!SAFE_ID.test(studentId)) throw new Error("Invalid upload path.");
  const base = rootDir(root);
  const uploads = path.resolve(base, UPLOAD_DIR);
  const file = path.resolve(base, relativePath);
  const own = path.join(uploads, studentId) + path.sep;
  const legacy = path.dirname(file) === uploads; // flat file from before accounts
  if (!file.startsWith(own) && !legacy) throw new Error("Invalid upload path.");
  return file;
}

/** Saves the PDF and returns its project-relative path. */
export async function saveUpload(studentId: string, docId: string, bytes: Uint8Array, root?: string): Promise<string> {
  if (!SAFE_ID.test(docId)) throw new Error("Invalid upload path.");
  const relativePath = `${UPLOAD_DIR}/${studentId}/${docId}.pdf`;
  const file = resolveUpload(studentId, relativePath, root);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, bytes);
  return relativePath;
}

export async function readUpload(studentId: string, relativePath: string, root?: string): Promise<Uint8Array> {
  return new Uint8Array(await fs.readFile(resolveUpload(studentId, relativePath, root)));
}

export async function deleteUpload(studentId: string, relativePath: string, root?: string): Promise<void> {
  await fs.rm(resolveUpload(studentId, relativePath, root), { force: true });
}

/** Removes every PDF a student uploaded (used when an account is deleted). */
export async function deleteStudentUploads(studentId: string, root?: string): Promise<void> {
  if (!SAFE_ID.test(studentId)) throw new Error("Invalid upload path.");
  await fs.rm(path.join(rootDir(root), UPLOAD_DIR, studentId), { recursive: true, force: true });
}
