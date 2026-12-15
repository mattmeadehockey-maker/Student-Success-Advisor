/**
 * The shared library: documents an admin adds (handbooks, policies, catalogs, study guides), tagged with the
 * institution they apply to (by id; a school that is not a customer is tagged by name). Each is split into passages the
 * Advisor can search; students only ever get their own institution's documents plus the ones tagged for everyone. No
 * Next imports, so tests run it on an in-memory database.
 */

import { and, asc, desc, eq, isNotNull, isNull, lt, or } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accountProfiles, institutions, knowledgeChunks, libraryDocs, type LIBRARY_KINDS } from "@/shared/db/schema";
import { splitText } from "./chunk";
import { passagesFor } from "./sources";
import { institutionIdForName, isForAudience, studentAudience, writeSource } from "./store";

export type LibraryKind = (typeof LIBRARY_KINDS)[number];

export const MAX_LIBRARY_CHARS = 200_000;

const cleanSchool = (s: string | null | undefined) => s?.trim().replace(/\s+/g, " ") || null;

/**
 * Adds a document and indexes it. Returns its id, or null if there was no usable text. A web document remembers
 * whether its links were followed, so it can be read again the same way.
 */
export function addLibraryDoc(
  db: Db,
  input: {
    title: string;
    kind: LibraryKind;
    school?: string | null;
    sourceUrl?: string | null;
    text: string;
    followLinks?: boolean;
    fetchedAt?: Date | null;
  },
): string | null {
  const text = input.text.trim().slice(0, MAX_LIBRARY_CHARS);
  const title = input.title.trim();
  if (!title || splitText(text).length === 0) return null;
  const typed = cleanSchool(input.school);
  // A name that means a customer institution ("Babson") is stored as that institution, by id.
  const institutionId = institutionIdForName(db, typed);
  const school = institutionId
    ? (db.select({ n: institutions.name }).from(institutions).where(eq(institutions.id, institutionId)).get()?.n ??
      typed)
    : typed;
  const row = db
    .insert(libraryDocs)
    .values({
      title,
      kind: input.kind,
      institutionId,
      school,
      sourceUrl: input.sourceUrl?.trim() || null,
      followLinks: input.followLinks ?? false,
      fetchedAt: input.fetchedAt ?? null,
    })
    .returning({ id: libraryDocs.id })
    .get();
  indexLibraryText(db, { id: row.id, title, school, institutionId }, text);
  return row.id;
}

function indexLibraryText(
  db: Db,
  doc: { id: string; title: string; school: string | null; institutionId: string | null },
  text: string,
): boolean {
  const passages = passagesFor(
    { kind: "library", sourceId: doc.id, title: doc.title, href: `/library/${doc.id}` },
    text,
  ).map((p) => ({ ...p, school: doc.school, institutionId: doc.institutionId }));
  return writeSource(db, null, passages);
}

/**
 * Puts a document's freshly read text in place of the old (the passages are only rewritten if the text changed) and
 * notes when it was read. Returns whether the text changed; an empty new text keeps the old one.
 */
export function replaceLibraryText(db: Db, docId: string, text: string, now: Date = new Date()): boolean {
  const doc = db.select().from(libraryDocs).where(eq(libraryDocs.id, docId)).get();
  if (!doc) return false;
  const clean = text.trim().slice(0, MAX_LIBRARY_CHARS);
  if (splitText(clean).length === 0) return false;
  const changed = indexLibraryText(db, doc, clean);
  db.update(libraryDocs).set({ fetchedAt: now }).where(eq(libraryDocs.id, docId)).run();
  return changed;
}

export const REFRESH_AFTER_DAYS = 30;

/** Web documents last read more than REFRESH_AFTER_DAYS ago (or never noted), oldest first. */
export function staleWebDocs(db: Db, now: Date = new Date()) {
  const cutoff = new Date(now.getTime() - REFRESH_AFTER_DAYS * 86_400_000);
  return db
    .select()
    .from(libraryDocs)
    .where(and(isNotNull(libraryDocs.sourceUrl), or(isNull(libraryDocs.fetchedAt), lt(libraryDocs.fetchedAt, cutoff))))
    .orderBy(asc(libraryDocs.fetchedAt))
    .all();
}

export function getLibraryDoc(db: Db, docId: string) {
  return db.select().from(libraryDocs).where(eq(libraryDocs.id, docId)).get() ?? null;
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

/** A document and its text for one student, or null if it does not exist or is for another institution. */
export function libraryDocFor(db: Db, studentId: string, docId: string, asAdmin = false) {
  const doc = db.select().from(libraryDocs).where(eq(libraryDocs.id, docId)).get();
  if (!doc) return null;
  if (!asAdmin && !isForAudience(doc, studentAudience(db, studentId))) return null;
  return { doc, text: libraryText(db, doc.id) };
}

/** A document's passages joined in order (what the Advisor searches, and what a calendar's dates are read from). */
export function libraryText(db: Db, docId: string): string {
  return db
    .select({ t: knowledgeChunks.text })
    .from(knowledgeChunks)
    .where(
      and(isNull(knowledgeChunks.studentId), eq(knowledgeChunks.kind, "library"), eq(knowledgeChunks.sourceId, docId)),
    )
    .orderBy(knowledgeChunks.position)
    .all()
    .map((r) => r.t)
    .join("\n\n");
}
