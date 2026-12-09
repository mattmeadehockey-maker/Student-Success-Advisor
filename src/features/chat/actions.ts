"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentStudent, withDemoReadsAllowed } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { eq } from "drizzle-orm";
import { students } from "@/shared/db/schema";
import {
  deleteConversation as removeConversation,
  getConversation,
  listChat,
  listConversations,
  pinConversation,
  rateAnswer,
  RATING_REASONS,
  renameConversation as saveTitle,
  unpinConversation,
  type ChatChange,
  type ChatMessage,
  type Conversation,
  type ConversationLists,
} from "./data/messages";
import { runAction, type RunResult } from "./lib/do";
import { recordUse } from "@/shared/usage/usage";

const chatId = z.string().min(1).max(64);
const NOT_FOUND: ChatChange = { ok: false, message: "That chat wasn't found." };

/** Opens one of the student's saved chats (from Pinned, Recent or the Archive). */
export async function openConversation(
  conversationId: string,
): Promise<{ chat: Conversation; messages: ChatMessage[] } | null> {
  return withDemoReadsAllowed(async () => {
    const student = await getCurrentStudent();
    const id = chatId.safeParse(conversationId);
    if (!id.success) return null;
    const chat = getConversation(db, student.id, id.data);
    return chat ? { chat, messages: listChat(db, student.id, chat.id) } : null;
  }); // only reads, so the public demo allows it
}

/** The Pinned, Recent and Archive lists, fresh (after a chat ends or a list changes). */
export async function getConversationLists(): Promise<ConversationLists> {
  return withDemoReadsAllowed(async () => listConversations(db, (await getCurrentStudent()).id)); // only reads
}

/**
 * Pin keeps a chat on the Advisor page (up to 3); unpin lets it archive again after a day. The chat-list actions
 * don't revalidate: the page reloads its lists itself.
 */
export async function setChatPinned(conversationId: string, pinned: boolean): Promise<ChatChange> {
  const student = await getCurrentStudent();
  const id = chatId.safeParse(conversationId);
  if (!id.success) return NOT_FOUND;
  const out = pinned ? pinConversation(db, student.id, id.data) : unpinConversation(db, student.id, id.data);
  if (out.ok) recordUse(db, student.id, "saved-chat");
  return out;
}

export async function renameChat(conversationId: string, title: string): Promise<ChatChange> {
  const student = await getCurrentStudent();
  const id = chatId.safeParse(conversationId);
  if (!id.success || typeof title !== "string") return NOT_FOUND;
  const out = saveTitle(db, student.id, id.data, title);
  if (out.ok) recordUse(db, student.id, "saved-chat");
  return out;
}

const ratingInput = z.object({
  messageId: z.string().min(1).max(64),
  rating: z.enum(["up", "down"]).nullable(),
  reason: z.enum(RATING_REASONS).nullable().optional(),
});

/** Thumbs up or down on one of the student's saved answers (null takes it back), with an optional reason. */
export async function rateChatAnswer(input: unknown): Promise<ChatChange> {
  const student = await getCurrentStudent();
  const parsed = ratingInput.safeParse(input);
  if (!parsed.success) return { ok: false, message: "That rating wasn't understood." };
  const { messageId, rating, reason } = parsed.data;
  return rateAnswer(db, student.id, messageId, rating, reason ?? null);
}

/** Deletes a chat and its messages. */
export async function deleteChat(conversationId: string): Promise<ChatChange> {
  const student = await getCurrentStudent();
  const id = chatId.safeParse(conversationId);
  if (!id.success) return NOT_FOUND;
  return removeConversation(db, student.id, id.data);
}

/** Settings: lets the Advisor search (or stops it searching) the student's journal notes. */
export async function setAdvisorJournal(on: boolean): Promise<void> {
  const student = await getCurrentStudent();
  db.update(students).set({ advisorUsesJournal: !!on }).where(eq(students.id, student.id)).run();
  revalidatePath("/settings/privacy");
}

/** The student tapped a suggested action's button: re-check it against their own data, then do it. */
export async function runChatAction(action: unknown): Promise<RunResult> {
  const student = await getCurrentStudent();
  const result = runAction(db, student.id, action);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}
