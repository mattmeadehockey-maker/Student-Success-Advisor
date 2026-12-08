/**
 * The Advisor chat's saved conversation: one rolling thread per student. No `server-only` import, so tests run it on an
 * in-memory database.
 */

import { desc, eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { chatMessages } from "@/shared/db/schema";

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
}

/** Longest question accepted, in characters. */
export const MAX_QUESTION_LENGTH = 2000;
/** How many earlier messages go to the model with a new question. */
export const HISTORY_FOR_MODEL = 20;
/** How many messages the page shows (the oldest are left off a very long thread). */
const SHOWN = 200;

/** The thread, oldest first. */
export function listChat(db: Db, studentId: string, limit = SHOWN): ChatMessage[] {
  return db
    .select({ id: chatMessages.id, role: chatMessages.role, content: chatMessages.content })
    .from(chatMessages)
    .where(eq(chatMessages.studentId, studentId))
    .orderBy(desc(chatMessages.createdAt), desc(chatMessages.id))
    .limit(limit)
    .all()
    .reverse();
}

export function addChatMessage(db: Db, studentId: string, role: ChatRole, content: string, at = new Date()): void {
  db.insert(chatMessages).values({ studentId, role, content, createdAt: at }).run();
}

export function clearChat(db: Db, studentId: string): void {
  db.delete(chatMessages).where(eq(chatMessages.studentId, studentId)).run();
}
