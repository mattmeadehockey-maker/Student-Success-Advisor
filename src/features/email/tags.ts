/** Admin tags on students. Plain functions on the database; no Next imports. */

import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { studentTags } from "@/shared/db/schema";

/** What each built-in tag does. Anyone can also make their own (a-z, 0-9, - and _, up to 24 characters). */
export const BUILT_IN_TAGS: Record<string, string> = {
  test: "Gets every email the moment it qualifies, ignoring the weekly budget and quiet hours. For checking emails.",
  beta: "Gets new kinds of email before everyone else.",
  vip: "Someone to look after by hand.",
  do_not_email: "Never emailed by the engine (account emails like password resets still go).",
  friends_family: "Friends and family, to leave out of the numbers.",
};

export const TAG_PATTERN = /^[a-z0-9_-]{1,24}$/;
export const MAX_TAGS = 10;

export const normalizeTag = (raw: string) => raw.trim().toLowerCase().replace(/\s+/g, "_");

export function listTags(db: Db, studentId: string): string[] {
  return db
    .select({ tag: studentTags.tag })
    .from(studentTags)
    .where(eq(studentTags.studentId, studentId))
    .orderBy(studentTags.tag)
    .all()
    .map((r) => r.tag);
}

export function tagsByStudent(db: Db, studentIds?: string[]): Map<string, string[]> {
  const rows = (
    studentIds
      ? studentIds.length === 0
        ? []
        : db
            .select({ id: studentTags.studentId, tag: studentTags.tag })
            .from(studentTags)
            .where(inArray(studentTags.studentId, studentIds))
            .all()
      : db.select({ id: studentTags.studentId, tag: studentTags.tag }).from(studentTags).all()
  ) as { id: string; tag: string }[];
  const out = new Map<string, string[]>();
  for (const r of rows) out.set(r.id, [...(out.get(r.id) ?? []), r.tag].sort());
  return out;
}

export type TagResult = { ok: true; tag: string } | { ok: false; message: string };

export function addTag(db: Db, studentId: string, raw: string, createdBy: string | null = null): TagResult {
  const tag = normalizeTag(raw);
  if (!TAG_PATTERN.test(tag)) return { ok: false, message: "Tags use a-z, 0-9, - and _ (up to 24 characters)." };
  const existing = listTags(db, studentId);
  if (existing.includes(tag)) return { ok: true, tag };
  if (existing.length >= MAX_TAGS) return { ok: false, message: `At most ${MAX_TAGS} tags on one student.` };
  db.insert(studentTags).values({ studentId, tag, createdBy }).onConflictDoNothing().run();
  return { ok: true, tag };
}

export function removeTag(db: Db, studentId: string, raw: string): void {
  db.delete(studentTags)
    .where(and(eq(studentTags.studentId, studentId), eq(studentTags.tag, normalizeTag(raw))))
    .run();
}

/** Adds or removes one tag on many students at once. Returns how many were changed. */
export function bulkTag(
  db: Db,
  studentIds: string[],
  raw: string,
  add: boolean,
  createdBy: string | null = null,
): number {
  let n = 0;
  for (const id of studentIds) {
    const had = listTags(db, id).includes(normalizeTag(raw));
    if (add) {
      const r = addTag(db, id, raw, createdBy);
      if (r.ok && !had) n += 1;
    } else if (had) {
      removeTag(db, id, raw);
      n += 1;
    }
  }
  return n;
}
