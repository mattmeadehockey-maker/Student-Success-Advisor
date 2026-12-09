/**
 * What students tell the owner: feedback, feature ideas with votes, a one-question pulse, and why someone left. Plain
 * functions over a database handle. Admin sees these without names. No Next imports, so tests run on `:memory:`.
 */

import { and, desc, eq, gte, isNotNull, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, feedbackItems, ideaVotes } from "@/shared/db/schema";

export const MESSAGE_MAX = 1000;
const DAY = 86_400_000;
/** The pulse is asked at most this often, and only once an account is this old. */
export const PULSE_EVERY_DAYS = 45;
export const PULSE_MIN_ACCOUNT_DAYS = 7;
const MAX_OPEN_PER_DAY = 10;

export type Result = { ok: true } | { ok: false; message: string };

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** Free feedback or a feature idea from a signed-in student. */
export function addFeedback(
  db: Db,
  studentId: string,
  kind: "feedback" | "idea",
  raw: string,
  now: Date = new Date(),
): Result {
  const message = clean(raw);
  if (message.length < 3) return { ok: false, message: "Write a few words first." };
  if (message.length > MESSAGE_MAX) return { ok: false, message: `Keep it to ${MESSAGE_MAX} characters.` };
  const today = db
    .select({ n: sql<number>`count(*)` })
    .from(feedbackItems)
    .where(and(eq(feedbackItems.studentId, studentId), gte(feedbackItems.createdAt, new Date(now.getTime() - DAY))))
    .get();
  if (Number(today?.n ?? 0) >= MAX_OPEN_PER_DAY) return { ok: false, message: "That's plenty for today. Thank you!" };
  db.insert(feedbackItems).values({ studentId, kind, message, createdAt: now }).run();
  return { ok: true };
}

/** The "why are you leaving" note, saved with no link to the student. */
export function addLeavingNote(db: Db, raw: string, now: Date = new Date()): void {
  const message = clean(raw).slice(0, MESSAGE_MAX);
  if (message) db.insert(feedbackItems).values({ studentId: null, kind: "leaving", message, createdAt: now }).run();
}

export function recordPulse(db: Db, studentId: string, rating: number | null, now: Date = new Date()): Result {
  if (rating !== null && !(Number.isInteger(rating) && rating >= 1 && rating <= 5))
    return { ok: false, message: "Pick 1 to 5." };
  db.insert(feedbackItems).values({ studentId, kind: "pulse", rating, createdAt: now }).run();
  return { ok: true };
}

/** Whether to show the pulse question: an account at least a week old, not asked (or skipped) in the last 45 days. */
export function pulseDue(db: Db, studentId: string, now: Date = new Date()): boolean {
  const acct = db.select({ at: accounts.createdAt }).from(accounts).where(eq(accounts.studentId, studentId)).get();
  if (!acct || now.getTime() - acct.at.getTime() < PULSE_MIN_ACCOUNT_DAYS * DAY) return false;
  const recent = db
    .select({ n: sql<number>`count(*)` })
    .from(feedbackItems)
    .where(
      and(
        eq(feedbackItems.studentId, studentId),
        eq(feedbackItems.kind, "pulse"),
        gte(feedbackItems.createdAt, new Date(now.getTime() - PULSE_EVERY_DAYS * DAY)),
      ),
    )
    .get();
  return Number(recent?.n ?? 0) === 0;
}

export interface Idea {
  id: string;
  message: string;
  votes: number;
  mine: boolean;
  done: boolean;
}

/** Open ideas, most votes first; the student's own vote marked. An idea is voted for by its author at once. */
export function listIdeas(db: Db, studentId: string): Idea[] {
  const rows = db
    .select({
      id: feedbackItems.id,
      message: feedbackItems.message,
      status: feedbackItems.status,
      votes: sql<number>`(select count(*) from idea_votes v where v.idea_id = ${feedbackItems.id})`,
      mine: sql<number>`(select count(*) from idea_votes v where v.idea_id = ${feedbackItems.id} and v.student_id = ${studentId})`,
    })
    .from(feedbackItems)
    .where(eq(feedbackItems.kind, "idea"))
    .orderBy(desc(sql`3`), desc(feedbackItems.createdAt))
    .limit(100)
    .all();
  return rows.map((r) => ({
    id: r.id,
    message: r.message ?? "",
    votes: Number(r.votes),
    mine: Number(r.mine) > 0,
    done: r.status === "done",
  }));
}

/** Adds or removes the student's vote on an idea. */
export function toggleVote(db: Db, studentId: string, ideaId: string): Result {
  const idea = db
    .select({ id: feedbackItems.id })
    .from(feedbackItems)
    .where(and(eq(feedbackItems.id, ideaId), eq(feedbackItems.kind, "idea")))
    .get();
  if (!idea) return { ok: false, message: "That idea is gone." };
  const have = db
    .select({ id: ideaVotes.ideaId })
    .from(ideaVotes)
    .where(and(eq(ideaVotes.ideaId, ideaId), eq(ideaVotes.studentId, studentId)))
    .get();
  if (have)
    db.delete(ideaVotes)
      .where(and(eq(ideaVotes.ideaId, ideaId), eq(ideaVotes.studentId, studentId)))
      .run();
  else db.insert(ideaVotes).values({ ideaId, studentId }).run();
  return { ok: true };
}

export interface InboxItem {
  id: string;
  kind: "feedback" | "idea" | "leaving";
  message: string;
  votes: number;
  done: boolean;
  at: Date;
}

/** What the admin reads: newest first, no names. */
export function inbox(db: Db, limit = 100): InboxItem[] {
  return db
    .select({
      id: feedbackItems.id,
      kind: feedbackItems.kind,
      message: feedbackItems.message,
      status: feedbackItems.status,
      at: feedbackItems.createdAt,
      votes: sql<number>`(select count(*) from idea_votes v where v.idea_id = ${feedbackItems.id})`,
    })
    .from(feedbackItems)
    .where(isNotNull(feedbackItems.message))
    .orderBy(desc(feedbackItems.createdAt))
    .limit(limit)
    .all()
    .map((r) => ({
      id: r.id,
      kind: r.kind as InboxItem["kind"],
      message: r.message ?? "",
      votes: Number(r.votes),
      done: r.status === "done",
      at: r.at,
    }));
}

export function setDone(db: Db, id: string, done: boolean): void {
  db.update(feedbackItems)
    .set({ status: done ? "done" : "new" })
    .where(eq(feedbackItems.id, id))
    .run();
}

/** Pulse results over the last `days` days: average rating, how many answered, and the 1-5 spread. */
export function pulseSummary(db: Db, days = 90, now: Date = new Date()) {
  const rows = db
    .select({ r: feedbackItems.rating })
    .from(feedbackItems)
    .where(
      and(
        eq(feedbackItems.kind, "pulse"),
        isNotNull(feedbackItems.rating),
        gte(feedbackItems.createdAt, new Date(now.getTime() - days * DAY)),
      ),
    )
    .all();
  const spread = [1, 2, 3, 4, 5].map((n) => rows.filter((r) => r.r === n).length);
  const total = rows.length;
  return { total, average: total ? rows.reduce((a, r) => a + (r.r ?? 0), 0) / total : null, spread };
}
