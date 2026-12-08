/**
 * The Advisor's search index: write passages for a source, drop stale ones, and search by keyword (SQLite FTS5, BM25).
 * Every search is limited to the student's own passages plus the shared school library; that rule lives in `search`
 * and nowhere else. No Next imports, so tests run it on an in-memory database.
 */

import { and, eq, inArray, isNull, notInArray } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { knowledgeChunks, type KNOWLEDGE_KINDS } from "@/shared/db/schema";
import { searchWords } from "./chunk";

export type KnowledgeKind = (typeof KNOWLEDGE_KINDS)[number];

export interface Passage {
  kind: KnowledgeKind;
  sourceId: string;
  courseId?: string | null;
  title: string;
  text: string;
  href?: string | null;
  /** Hash of the whole source; if it matches what is stored, the source is left alone. */
  contentHash: string;
  position?: number;
}

/** Who owns the passages: a student, or null for the shared school library. */
type Owner = string | null;

const ownerIs = (owner: Owner) =>
  owner === null ? isNull(knowledgeChunks.studentId) : eq(knowledgeChunks.studentId, owner);

/** Replaces one source's passages (all passed in `passages`, sharing a hash), unless the stored hash already matches. */
export function writeSource(db: Db, owner: Owner, passages: Passage[]): boolean {
  if (passages.length === 0) return false;
  const { kind, sourceId, contentHash } = passages[0];
  const where = and(ownerIs(owner), eq(knowledgeChunks.kind, kind), eq(knowledgeChunks.sourceId, sourceId));
  const have = db.select({ h: knowledgeChunks.contentHash }).from(knowledgeChunks).where(where).limit(1).get();
  if (have?.h === contentHash) return false;
  db.transaction((tx) => {
    tx.delete(knowledgeChunks).where(where).run();
    tx.insert(knowledgeChunks)
      .values(
        passages.map((p, i) => ({
          studentId: owner,
          kind: p.kind,
          sourceId: p.sourceId,
          courseId: p.courseId ?? null,
          title: p.title,
          text: p.text,
          href: p.href ?? null,
          contentHash: p.contentHash,
          position: p.position ?? i,
        })),
      )
      .run();
  });
  return true;
}

/** Deletes the owner's passages of `kind` whose source is not in `keep` (a source that was deleted or emptied). */
export function dropMissing(db: Db, owner: Owner, kind: KnowledgeKind, keep: readonly string[]): number {
  const base = and(ownerIs(owner), eq(knowledgeChunks.kind, kind));
  const where = keep.length ? and(base, notInArray(knowledgeChunks.sourceId, [...keep])) : base;
  return db.delete(knowledgeChunks).where(where).run().changes;
}

export interface Hit {
  id: string;
  kind: KnowledgeKind;
  sourceId: string;
  courseId: string | null;
  title: string;
  text: string;
  href: string | null;
  /** Lower is better (BM25). */
  score: number;
}

export interface SearchOptions {
  kinds?: readonly KnowledgeKind[];
  courseId?: string;
  limit?: number;
}

/** The best passages for a question, from this student's own passages and the shared library only. */
export function search(db: Db, studentId: string, query: string, opts: SearchOptions = {}): Hit[] {
  const ws = searchWords(query);
  if (ws.length === 0) return [];
  const match = ws.map((w) => `"${w}"`).join(" OR ");
  const clauses = ["knowledge_fts MATCH @match", "(c.student_id = @student OR c.student_id IS NULL)"];
  const params: Record<string, string | number> = { match, student: studentId, limit: Math.min(opts.limit ?? 8, 30) };
  if (opts.kinds?.length) clauses.push(`c.kind IN (${opts.kinds.map((_, i) => `@k${i}`).join(",")})`);
  opts.kinds?.forEach((k, i) => (params[`k${i}`] = k));
  if (opts.courseId) {
    clauses.push("(c.course_id = @course OR c.course_id IS NULL)");
    params.course = opts.courseId;
  }
  const rows = db.$client
    .prepare(
      `SELECT c.id, c.kind, c.source_id AS sourceId, c.course_id AS courseId, c.title, c.text, c.href,
              bm25(knowledge_fts, 4.0, 1.0) AS score
         FROM knowledge_fts JOIN knowledge_chunks c ON c.rowid = knowledge_fts.rowid
        WHERE ${clauses.join(" AND ")}
        ORDER BY score LIMIT @limit`,
    )
    .all(params) as Hit[];
  return rows;
}

/** Passages by id (only ones this student may see), for turning citations back into links. */
export function passagesByIds(db: Db, studentId: string, ids: readonly string[]) {
  if (ids.length === 0) return [];
  return db
    .select()
    .from(knowledgeChunks)
    .where(and(inArray(knowledgeChunks.id, [...ids])))
    .all()
    .filter((r) => r.studentId === null || r.studentId === studentId);
}
