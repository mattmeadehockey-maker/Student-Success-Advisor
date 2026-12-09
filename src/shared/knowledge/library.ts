/**
 * The shared school library: documents an admin adds (handbooks, policies, catalogs, study guides), tagged with the
 * school they apply to. Each is split into passages the Advisor can search; students only ever get their own school's
 * documents plus the ones tagged for every school. No Next imports, so tests run it on an in-memory database.
 */

import { and, desc, eq, isNull } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accountProfiles, knowledgeChunks, libraryDocs, type LIBRARY_KINDS } from "@/shared/db/schema";
import { splitText } from "./chunk";
import { passagesFor } from "./sources";
import { schoolsMatch, studentSchool, writeSource } from "./store";

export type LibraryKind = (typeof LIBRARY_KINDS)[number];

export const MAX_LIBRARY_CHARS = 200_000;

const cleanSchool = (s: string | null | undefined) => s?.trim().replace(/\s+/g, " ") || null;

/** Adds a document and indexes it. Returns its id, or null if there was no usable text. */
export function addLibraryDoc(
  db: Db,
  input: { title: string; kind: LibraryKind; school?: string | null; sourceUrl?: string | null; text: string },
): string | null {
  const text = input.text.trim().slice(0, MAX_LIBRARY_CHARS);
  const title = input.title.trim();
  if (!title || splitText(text).length === 0) return null;
  const school = cleanSchool(input.school);
  const row = db
    .insert(libraryDocs)
    .values({ title, kind: input.kind, school, sourceUrl: input.sourceUrl?.trim() || null })
    .returning({ id: libraryDocs.id })
    .get();
  const passages = passagesFor({ kind: "library", sourceId: row.id, title, href: `/library/${row.id}` }, text).map(
    (p) => ({ ...p, school }),
  );
  writeSource(db, null, passages);
  return row.id;
}

export function deleteLibraryDoc(db: Db, docId: string): boolean {
  db.delete(knowledgeChunks)
    .where(
      and(isNull(knowledgeChunks.studentId), eq(knowledgeChunks.kind, "library"), eq(knowledgeChunks.sourceId, docId)),
    )
    .run();
  return db.delete(libraryDocs).where(eq(libraryDocs.id, docId)).run().changes > 0;
}

export function listLibraryDocs(db: Db) {
  return db.select().from(libraryDocs).orderBy(desc(libraryDocs.createdAt)).all();
}

/** Schools students have written on their profile (distinct, as typed first), for the admin's school picker. */
export function knownSchools(db: Db): string[] {
  const seen = new Map<string, string>();
  const add = (s: string | null) => {
    const v = cleanSchool(s);
    if (v && !seen.has(v.toLowerCase())) seen.set(v.toLowerCase(), v);
  };
  for (const r of db.select({ s: accountProfiles.school }).from(accountProfiles).all()) add(r.s);
  for (const r of db.select({ s: libraryDocs.school }).from(libraryDocs).all()) add(r.s);
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

/** A document and its text for one student, or null if it does not exist or is for another school. */
export function libraryDocFor(db: Db, studentId: string, docId: string, asAdmin = false) {
  const doc = db.select().from(libraryDocs).where(eq(libraryDocs.id, docId)).get();
  if (!doc) return null;
  const mine = studentSchool(db, studentId);
  if (!asAdmin && doc.school && !schoolsMatch(doc.school, mine)) return null;
  const text = db
    .select({ t: knowledgeChunks.text })
    .from(knowledgeChunks)
    .where(
      and(isNull(knowledgeChunks.studentId), eq(knowledgeChunks.kind, "library"), eq(knowledgeChunks.sourceId, doc.id)),
    )
    .orderBy(knowledgeChunks.position)
    .all()
    .map((r) => r.t)
    .join("\n\n");
  return { doc, text };
}
