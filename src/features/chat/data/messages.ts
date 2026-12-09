/**
 * The Advisor's saved chats: conversations and their messages. Every function takes the student's id and touches only
 * that student's rows. No `server-only` import, so tests run it on an in-memory database.
 */

import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { chatConversations, chatMessages, courses } from "@/shared/db/schema";
import { RATING_REASONS, type AnswerRating } from "../lib/rating";
import { MAX_TITLE_LENGTH, titleFromQuestion } from "../lib/title";

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  /** The student's thumbs on an answer; null when unrated (and always null on their own questions). */
  rating?: AnswerRating | null;
}

export { RATING_REASONS, type AnswerRating };

export interface Conversation {
  id: string;
  title: string;
  courseId: string | null;
  pinned: boolean;
  /** When the last message was saved (ms since 1970), for "2 hours ago". */
  lastMessageAt: number;
}

export interface ConversationLists {
  /** At most MAX_PINNED, oldest pin first. */
  pinned: Conversation[];
  /** At most MAX_RECENT unpinned chats from the last day, newest first. */
  recent: Conversation[];
  /** Everything else, newest first: hidden from the Advisor page but still openable. */
  archived: Conversation[];
}

/** Longest question accepted, in characters. */
export const MAX_QUESTION_LENGTH = 2000;
/** How many earlier messages of the open chat go to the model with a new question. */
export const HISTORY_FOR_MODEL = 20;
/** How many messages a chat shows (the oldest are left off a very long one). */
const SHOWN = 200;
export const MAX_PINNED = 3;
export const MAX_RECENT = 3;
/** Unpinned chats with no message for this long are archived. */
export const RECENT_FOR_MS = 24 * 60 * 60 * 1000;
export { MAX_TITLE_LENGTH, titleFromQuestion };

const summary = (r: typeof chatConversations.$inferSelect): Conversation => ({
  id: r.id,
  title: r.title,
  courseId: r.courseId,
  pinned: r.pinnedAt !== null,
  lastMessageAt: r.lastMessageAt.getTime(),
});

/** The student's chats, split the way the Advisor page shows them. */
export function listConversations(db: Db, studentId: string, now: Date = new Date()): ConversationLists {
  const rows = db
    .select()
    .from(chatConversations)
    .where(eq(chatConversations.studentId, studentId))
    .orderBy(desc(chatConversations.lastMessageAt), desc(chatConversations.id))
    .all();
  const pinnedRows = rows
    .filter((r) => r.pinnedAt !== null)
    .sort((a, b) => a.pinnedAt!.getTime() - b.pinnedAt!.getTime());
  const pinned = pinnedRows.slice(0, MAX_PINNED);
  const shown = new Set(pinned.map((r) => r.id));
  const cutoff = now.getTime() - RECENT_FOR_MS;
  const recent = rows
    .filter((r) => !shown.has(r.id) && r.pinnedAt === null && r.lastMessageAt.getTime() >= cutoff)
    .slice(0, MAX_RECENT);
  for (const r of recent) shown.add(r.id);
  return {
    pinned: pinned.map(summary),
    recent: recent.map(summary),
    archived: rows.filter((r) => !shown.has(r.id)).map(summary),
  };
}

/** One of the student's chats, or null when it isn't theirs (or is gone). */
export function getConversation(db: Db, studentId: string, conversationId: string): Conversation | null {
  const row = db
    .select()
    .from(chatConversations)
    .where(and(eq(chatConversations.id, conversationId), eq(chatConversations.studentId, studentId)))
    .get();
  return row ? summary(row) : null;
}

/**
 * Starts a chat, titled from its first question. A course id is kept only when the course is the student's own (the
 * pop-up on a course page).
 */
export function createConversation(
  db: Db,
  studentId: string,
  opts: { question: string; courseId?: string | null; at?: Date },
): string {
  const at = opts.at ?? new Date();
  const own = opts.courseId
    ? db
        .select({ id: courses.id })
        .from(courses)
        .where(and(eq(courses.id, opts.courseId), eq(courses.studentId, studentId)))
        .get()
    : undefined;
  return db
    .insert(chatConversations)
    .values({
      studentId,
      title: titleFromQuestion(opts.question),
      courseId: own?.id ?? null,
      createdAt: at,
      lastMessageAt: at,
    })
    .returning({ id: chatConversations.id })
    .get().id;
}

/** A chat's messages, oldest first; empty when the chat isn't the student's. */
export function listChat(db: Db, studentId: string, conversationId: string, limit = SHOWN): ChatMessage[] {
  return db
    .select({
      id: chatMessages.id,
      role: chatMessages.role,
      content: chatMessages.content,
      rating: chatMessages.rating,
    })
    .from(chatMessages)
    .where(and(eq(chatMessages.studentId, studentId), eq(chatMessages.conversationId, conversationId)))
    .orderBy(desc(chatMessages.createdAt), desc(chatMessages.id))
    .limit(limit)
    .all()
    .reverse();
}

/** Saves a message to one of the student's chats and moves the chat to the top. False when the chat isn't theirs. */
export function addChatMessage(
  db: Db,
  studentId: string,
  conversationId: string,
  role: ChatRole,
  content: string,
  at = new Date(),
): boolean {
  const moved = db
    .update(chatConversations)
    .set({ lastMessageAt: at })
    .where(and(eq(chatConversations.id, conversationId), eq(chatConversations.studentId, studentId)))
    .returning({ id: chatConversations.id })
    .all();
  if (moved.length === 0) return false;
  db.insert(chatMessages).values({ studentId, conversationId, role, content, createdAt: at }).run();
  return true;
}

export type ChatChange = { ok: true } | { ok: false; message: string };

const NOT_FOUND: ChatChange = { ok: false, message: "That chat wasn't found." };

/** Pins a chat so it stays on the Advisor page. Refuses a fourth pin. */
export function pinConversation(db: Db, studentId: string, conversationId: string, now = new Date()): ChatChange {
  const chat = getConversation(db, studentId, conversationId);
  if (!chat) return NOT_FOUND;
  if (chat.pinned) return { ok: true };
  const pinned = db
    .select({ id: chatConversations.id })
    .from(chatConversations)
    .where(and(eq(chatConversations.studentId, studentId), isNotNull(chatConversations.pinnedAt)))
    .all();
  if (pinned.length >= MAX_PINNED)
    return { ok: false, message: `You can pin up to ${MAX_PINNED} chats. Unpin one first.` };
  db.update(chatConversations)
    .set({ pinnedAt: now })
    .where(and(eq(chatConversations.id, conversationId), eq(chatConversations.studentId, studentId)))
    .run();
  return { ok: true };
}

export function unpinConversation(db: Db, studentId: string, conversationId: string): ChatChange {
  const done = db
    .update(chatConversations)
    .set({ pinnedAt: null })
    .where(and(eq(chatConversations.id, conversationId), eq(chatConversations.studentId, studentId)))
    .returning({ id: chatConversations.id })
    .all();
  return done.length ? { ok: true } : NOT_FOUND;
}

export function renameConversation(db: Db, studentId: string, conversationId: string, title: string): ChatChange {
  const clean = title.replace(/\s+/g, " ").trim();
  if (!clean) return { ok: false, message: "Give the chat a name." };
  if (clean.length > MAX_TITLE_LENGTH)
    return { ok: false, message: `Use ${MAX_TITLE_LENGTH} characters or fewer for the name.` };
  const done = db
    .update(chatConversations)
    .set({ title: clean })
    .where(and(eq(chatConversations.id, conversationId), eq(chatConversations.studentId, studentId)))
    .returning({ id: chatConversations.id })
    .all();
  return done.length ? { ok: true } : NOT_FOUND;
}

/** Deletes a chat and its messages (the search index drops them on its next refresh). */
export function deleteConversation(db: Db, studentId: string, conversationId: string): ChatChange {
  const done = db
    .delete(chatConversations)
    .where(and(eq(chatConversations.id, conversationId), eq(chatConversations.studentId, studentId)))
    .returning({ id: chatConversations.id })
    .all();
  return done.length ? { ok: true } : NOT_FOUND;
}

/**
 * Rates one of the student's saved answers: "up", "down" (with an optional reason from RATING_REASONS), or null to take
 * the rating back. Refuses a message that isn't theirs or isn't an answer.
 */
export function rateAnswer(
  db: Db,
  studentId: string,
  messageId: string,
  rating: AnswerRating | null,
  reason?: string | null,
  now = new Date(),
): ChatChange {
  const keep = rating === "down" && reason && (RATING_REASONS as readonly string[]).includes(reason) ? reason : null;
  const done = db
    .update(chatMessages)
    .set({ rating, ratingReason: keep, ratedAt: rating ? now : null })
    .where(
      and(eq(chatMessages.id, messageId), eq(chatMessages.studentId, studentId), eq(chatMessages.role, "assistant")),
    )
    .returning({ id: chatMessages.id })
    .all();
  return done.length ? { ok: true } : { ok: false, message: "That answer wasn't found." };
}

export interface RatedAnswer {
  id: string;
  rating: AnswerRating;
  reason: string | null;
  ratedAt: Date;
  /** The question the answer replied to ("" if it can't be found). */
  question: string;
  answer: string;
}

/** Admin: every rated answer, newest rating first, with the question it replied to. No student is named. */
export function listRatedAnswers(db: Db, limit = 100): RatedAnswer[] {
  const rows = db
    .select()
    .from(chatMessages)
    .where(isNotNull(chatMessages.rating))
    .orderBy(desc(chatMessages.ratedAt), desc(chatMessages.id))
    .limit(limit)
    .all();
  return rows.map((r) => {
    // The question is the nearest earlier message in the same chat (rowid order, since saves can share a millisecond).
    const q = r.conversationId
      ? db
          .select({ content: chatMessages.content })
          .from(chatMessages)
          .where(
            and(
              eq(chatMessages.conversationId, r.conversationId),
              eq(chatMessages.role, "user"),
              sql`${chatMessages}.rowid < (select rowid from chat_messages where id = ${r.id})`,
            ),
          )
          .orderBy(sql`${chatMessages}.rowid desc`)
          .limit(1)
          .get()
      : undefined;
    return {
      id: r.id,
      rating: r.rating!,
      reason: r.ratingReason,
      ratedAt: r.ratedAt ?? r.createdAt,
      question: q?.content ?? "",
      answer: r.content,
    };
  });
}
