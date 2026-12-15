/**
 * The Advisor's search index: write passages for a source, drop stale ones, and search by keyword (SQLite FTS5, BM25).
 * Every search is limited to the student's own passages plus the shared library; that rule lives in `search`
 * and nowhere else. No Next imports, so tests run it on an in-memory database.
 */

import { and, eq, inArray, isNotNull, isNull, notInArray } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accountProfiles, institutions, knowledgeChunks, type KNOWLEDGE_KINDS } from "@/shared/db/schema";
import { institutionOfStudent } from "@/shared/institution/institutions";
import { courseCodeTerms, searchWords } from "./chunk";

export type KnowledgeKind = (typeof KNOWLEDGE_KINDS)[number];

export interface Passage {
  kind: KnowledgeKind;
  sourceId: string;
  courseId?: string | null;
  /** Library passages: the institution they apply to (null with no `school` = every institution). */
  institutionId?: string | null;
  /** Library passages: a school named in free text, for schools that are not customers. */
  school?: string | null;
  title: string;
  text: string;
  href?: string | null;
  /** Hash of the whole source; if it matches what is stored, the source is left alone. */
  contentHash: string;
  position?: number;
}

/** Who owns the passages: a student, or null for the shared library. */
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
          institutionId: p.institutionId ?? null,
          school: p.school ?? null,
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

const schoolWords = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((w) => w && w !== "the");

/**
 * Whether two school names mean the same school: same words ignoring case and punctuation, or one is the other's
 * opening words ("Babson" matches "Babson College"). "Boston" would match both Boston schools; students are asked
 * for their school's full name, and an admin can tag a document with the exact name.
 */
export function schoolsMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = schoolWords(a ?? "");
  const y = schoolWords(b ?? "");
  if (x.length === 0 || y.length === 0) return false;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.every((w, i) => w === long[i]);
}

/**
 * Who a record is for: an institution (by id) or, for a school that is not a customer, a school named in free text.
 * A record with neither is for everyone.
 */
export interface Audience {
  institutionId: string | null;
  school: string | null;
}

/**
 * The audience a student belongs to, for matching institution documents, dates, booking pages and shared syllabi. A
 * student covered by an institution gets that institution (set by the site owner, so a typo or a different school
 * typed on their profile cannot send them another institution's documents). Everyone else gets what they wrote on
 * their profile, and if that names a customer institution ("Babson" for Babson College), that institution too, as it
 * always has.
 */
export function studentAudience(db: Db, studentId: string): Audience {
  const covered = institutionOfStudent(db, studentId);
  if (covered) return { institutionId: covered.id, school: covered.name };
  const row = db
    .select({ s: accountProfiles.school })
    .from(accountProfiles)
    .where(eq(accountProfiles.studentId, studentId))
    .get();
  const school = row?.s?.trim() || null;
  return { institutionId: school ? institutionIdForName(db, school) : null, school };
}

/** The school name that goes with a student: their institution's name, else what they wrote (null if none). */
export function studentSchool(db: Db, studentId: string): string | null {
  return studentAudience(db, studentId).school;
}

/** The customer institution a school name means ("Babson" is Babson College), or null. */
export function institutionIdForName(db: Db, name: string | null | undefined): string | null {
  if (!name?.trim()) return null;
  return (
    db
      .select({ id: institutions.id, name: institutions.name })
      .from(institutions)
      .all()
      .find((i) => schoolsMatch(i.name, name))?.id ?? null
  );
}

/** Whether a record tagged for `tag` is meant for this audience: by id, else by school name, else everyone. */
export function isForAudience(tag: { institutionId?: string | null; school?: string | null }, aud: Audience): boolean {
  if (tag.institutionId) return tag.institutionId === aud.institutionId;
  if (tag.school) return schoolsMatch(tag.school, aud.school);
  return true;
}

/** The free-text school tags in the library that mean this student's school (only untagged-by-institution ones). */
function schoolsFor(db: Db, aud: Audience): string[] {
  if (!aud.school) return [];
  const tags = db
    .selectDistinct({ s: knowledgeChunks.school })
    .from(knowledgeChunks)
    .where(
      and(isNull(knowledgeChunks.studentId), isNull(knowledgeChunks.institutionId), isNotNull(knowledgeChunks.school)),
    )
    .all();
  return tags.map((t) => t.s as string).filter((t) => schoolsMatch(aud.school, t));
}

/**
 * The one rule for which passages a student may get back (as SQL over `knowledge_chunks c`): their own, plus library
 * passages for every institution or theirs, narrowed by the search options.
 */
function visibleTo(
  db: Db,
  studentId: string,
  opts: SearchOptions,
): { clauses: string[]; params: Record<string, string> } {
  const aud = studentAudience(db, studentId);
  const mine = schoolsFor(db, aud);
  const tagged = `c.institution_id IS NULL AND (c.school IS NULL${mine.length ? ` OR c.school IN (${mine.map((_, i) => `@s${i}`).join(",")})` : ""})`;
  const clauses = [
    `(c.student_id = @student OR (c.student_id IS NULL AND ((${tagged})${aud.institutionId ? " OR c.institution_id = @inst" : ""})))`,
  ];
  const params: Record<string, string> = { student: studentId };
  if (aud.institutionId) params.inst = aud.institutionId;
  mine.forEach((m, i) => (params[`s${i}`] = m));
  if (opts.kinds?.length) clauses.push(`c.kind IN (${opts.kinds.map((_, i) => `@k${i}`).join(",")})`);
  opts.kinds?.forEach((k, i) => (params[`k${i}`] = k));
  if (opts.courseId) {
    clauses.push("(c.course_id = @course OR c.course_id IS NULL)");
    params.course = opts.courseId;
  }
  return { clauses, params };
}

const HIT_COLUMNS = "c.id, c.kind, c.source_id AS sourceId, c.course_id AS courseId, c.title, c.text, c.href";

/** The best passages for a question by keyword: this student's own passages, plus library passages for their institution. */
export function search(db: Db, studentId: string, query: string, opts: SearchOptions = {}): Hit[] {
  // Course codes count in both spellings ("law3560" and the phrase "law 3560"), next to the plain words.
  const terms = [...new Set([...courseCodeTerms(query), ...searchWords(query)])];
  if (terms.length === 0) return [];
  const { clauses, params } = visibleTo(db, studentId, opts);
  const rows = db.$client
    .prepare(
      `SELECT ${HIT_COLUMNS}, bm25(knowledge_fts, 4.0, 1.0) AS score
         FROM knowledge_fts JOIN knowledge_chunks c ON c.rowid = knowledge_fts.rowid
        WHERE knowledge_fts MATCH @match AND ${clauses.join(" AND ")}
        ORDER BY score LIMIT @limit`,
    )
    .all({ ...params, match: terms.map((w) => `"${w}"`).join(" OR "), limit: Math.min(opts.limit ?? 8, 30) }) as Hit[];
  return rows;
}

// --- Searching by meaning ----------------------------------------------------------------------------------------

/** Float32 values to the bytes stored in `knowledge_vectors` and back. */
export const vectorToBlob = (v: Float32Array) => Buffer.from(v.buffer, v.byteOffset, v.byteLength);
export const blobToVector = (b: Buffer) =>
  new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);

/** Dot product; the cosine, since stored and query vectors both have length 1. */
export function dot(a: Float32Array, b: Float32Array): number {
  const n = Math.min(a.length, b.length);
  let s = 0;
  for (let i = 0; i < n; i++) s += a[i] * b[i];
  return s;
}

/**
 * The passages whose vectors are closest to the question's (brute force: fine for the few thousand passages one student
 * can see). Only passages embedded with `model` count. Best first; `score` is the cosine (higher is better).
 */
export function vectorSearch(
  db: Db,
  studentId: string,
  query: Float32Array,
  model: string,
  opts: SearchOptions = {},
): Hit[] {
  const { clauses, params } = visibleTo(db, studentId, opts);
  const rows = db.$client
    .prepare(
      `SELECT ${HIT_COLUMNS}, v.vector AS vector
         FROM knowledge_chunks c JOIN knowledge_vectors v ON v.chunk_id = c.id
        WHERE v.model = @model AND ${clauses.join(" AND ")}`,
    )
    .all({ ...params, model }) as (Omit<Hit, "score"> & { vector: Buffer })[];
  return rows
    .map(({ vector, ...h }) => ({ ...h, score: dot(query, blobToVector(vector)) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(opts.limit ?? 8, 30));
}

/**
 * Reciprocal-rank fusion: merges ranked lists (best first) into one, so a passage both searches liked rises to the top
 * and one only a single search found still gets in. `k` damps how much the very top ranks count (60 is the usual).
 */
export function fuseRanks<T extends { id: string }>(lists: T[][], limit: number, k = 60, keep = 0): T[] {
  const score = new Map<string, number>();
  const item = new Map<string, T>();
  for (const list of lists)
    list.forEach((h, rank) => {
      score.set(h.id, (score.get(h.id) ?? 0) + 1 / (k + rank + 1));
      if (!item.has(h.id)) item.set(h.id, h);
    });
  const ranked = [...score.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  // Each list's best `keep` always make the cut: a passage only one method can see (library text with no vector yet,
  // a rare exact word) mustn't be crowded out by middling passages that merely show up in both lists.
  const chosen = new Set<string>();
  for (const list of lists) for (const h of list.slice(0, keep)) if (chosen.size < limit) chosen.add(h.id);
  for (const id of ranked) if (chosen.size < limit) chosen.add(id);
  return ranked.filter((id) => chosen.has(id)).map((id) => item.get(id) as T);
}

/** Turns texts into vectors for a question or for stored passages (Gemini in the app; a fake in tests). */
export type Embedder = (texts: string[], task: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY") => Promise<Float32Array[]>;

/**
 * Picks the passages that best answer `query` from `candidates`, best first, by their ids (a cheap model in the app;
 * a fake in tests). It may return fewer than asked, or ids it wasn't given; both are handled by the caller.
 */
export type Reranker = (query: string, candidates: readonly Hit[], want: number) => Promise<string[]>;

/** How many passages the second pass chooses among. */
export const RERANK_POOL = 24;

/**
 * Keyword and meaning search together. The question's vector comes from `embed`; when there is no embedder, or it
 * fails, this is the keyword search alone. With `rerank`, a wider pool is gathered and the reranker's picks come
 * first, topped up in the first pass's order; if it fails, the first pass's order stands. A question never fails
 * because of either.
 */
export async function hybridSearch(
  db: Db,
  studentId: string,
  query: string,
  opts: SearchOptions & { embed?: Embedder | null; model?: string; rerank?: Reranker | null } = {},
): Promise<Hit[]> {
  const limit = Math.min(opts.limit ?? 8, 30);
  const pool = opts.rerank ? Math.max(limit, RERANK_POOL) : limit;
  const wide = { ...opts, limit: Math.max(limit * 3, 20, pool) };
  const lists: Hit[][] = [search(db, studentId, query, wide)];
  if (opts.embed && opts.model && query.trim()) {
    try {
      const [q] = await opts.embed([query], "RETRIEVAL_QUERY");
      if (q) lists.push(vectorSearch(db, studentId, q, opts.model, wide));
    } catch {
      // Keyword order alone.
    }
  }
  // The first pass at `n` passages: each method's top 3 always make the cut (see fuseRanks).
  const firstPass = (n: number) => (lists.length > 1 ? fuseRanks(lists, n, 60, 3) : lists[0].slice(0, n));
  const candidates = firstPass(pool);
  if (!opts.rerank || candidates.length <= limit) return firstPass(limit);
  try {
    const byId = new Map(candidates.map((h) => [h.id, h]));
    const picked = [...new Set(await opts.rerank(query, candidates, limit))].filter((id) => byId.has(id));
    if (picked.length === 0) return firstPass(limit);
    const chosen = new Set(picked.slice(0, limit));
    for (const h of firstPass(limit)) if (chosen.size < limit) chosen.add(h.id);
    for (const h of candidates) if (chosen.size < limit) chosen.add(h.id);
    return [...chosen].map((id) => byId.get(id) as Hit);
  } catch {
    return firstPass(limit);
  }
}

/** The text a passage is embedded as: its title says what it is from, which helps the match. */
const embedText = (c: { title: string; text: string }) => `${c.title}\n${c.text}`.slice(0, 8000);

/**
 * Embeds passages that have no vector for `model` yet: the student's own (owner = their id) or the shared library
 * (owner = null), at most `max` at a time so one question never waits on a huge backlog. Returns how many were done.
 */
export async function embedMissing(db: Db, owner: Owner, embed: Embedder, model: string, max = 300): Promise<number> {
  const rows = db.$client
    .prepare(
      `SELECT c.id, c.title, c.text FROM knowledge_chunks c
         LEFT JOIN knowledge_vectors v ON v.chunk_id = c.id AND v.model = @model
        WHERE v.chunk_id IS NULL AND ${owner === null ? "c.student_id IS NULL" : "c.student_id = @owner"}
        ORDER BY c.created_at DESC LIMIT @max`,
    )
    .all({ model, max, ...(owner === null ? {} : { owner }) }) as { id: string; title: string; text: string }[];
  if (rows.length === 0) return 0;
  const vectors = await embed(rows.map(embedText), "RETRIEVAL_DOCUMENT");
  const put = db.$client.prepare(
    "INSERT INTO knowledge_vectors (chunk_id, model, vector) VALUES (?, ?, ?) ON CONFLICT(chunk_id) DO UPDATE SET model = excluded.model, vector = excluded.vector",
  );
  // A passage rewritten while its vector was being made is gone by now; skip it rather than fail the batch.
  const exists = db.$client.prepare("SELECT 1 FROM knowledge_chunks WHERE id = ?");
  db.$client.transaction(() => {
    rows.forEach((r, i) => {
      if (vectors[i] && exists.get(r.id)) put.run(r.id, model, vectorToBlob(vectors[i]));
    });
  })();
  return rows.length;
}

/** Passages by id (only ones this student may see), for turning citations back into links. */
export function passagesByIds(db: Db, studentId: string, ids: readonly string[]) {
  if (ids.length === 0) return [];
  const aud = studentAudience(db, studentId);
  return db
    .select()
    .from(knowledgeChunks)
    .where(and(inArray(knowledgeChunks.id, [...ids])))
    .all()
    .filter((r) => r.studentId === studentId || (r.studentId === null && isForAudience(r, aud)));
}
