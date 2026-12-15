"use server";

/**
 * Drafts the brief for a human advisor from the chat answer that suggested one. Reads only the signed-in student's own
 * conversation and facts; sends nothing anywhere. The student edits and copies it on the card.
 */

import { and, asc, eq, lte } from "drizzle-orm";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { chatMessages } from "@/shared/db/schema";
import { createGeminiClient } from "@/shared/gemini/client";
import { claimAi, geminiConfigured, resolveGemini } from "@/shared/gemini/config";
import { withAiScope } from "@/shared/gemini/usage-scope";
import { bookingLinkFor, type BookingLink } from "@/shared/institution/booking";
import { recordUse } from "@/shared/usage/usage";
import { chatContext } from "@/features/chat/data/context";
import { buildBrief } from "@/features/chat/lib/brief";
import { forModel } from "@/features/chat/lib/prompt";
import { draftHandoffBrief, HandoffError } from "./handoff";

export type HandoffResult =
  | { ok: true; brief: string; booking: BookingLink | null }
  | { ok: false; message: string; booking: BookingLink | null };

export async function draftAdvisorBrief(input: { messageId: string; topic: string }): Promise<HandoffResult> {
  const student = await getCurrentStudent();
  const booking = bookingLinkFor(db, student.id);
  const fail = (message: string): HandoffResult => ({ ok: false, message, booking });

  const answer = db
    .select()
    .from(chatMessages)
    .where(and(eq(chatMessages.id, String(input.messageId)), eq(chatMessages.studentId, student.id)))
    .get();
  if (!answer || answer.role !== "assistant" || !answer.conversationId) return fail("That answer isn't in your chats.");
  if (!geminiConfigured(student.id)) return fail("AI drafting isn't switched on for your account yet.");
  const claim = claimAi(student.id, "chat");
  if (!claim.ok) return fail(claim.message);

  const turns = db
    .select({ role: chatMessages.role, content: chatMessages.content })
    .from(chatMessages)
    .where(
      and(
        eq(chatMessages.studentId, student.id),
        eq(chatMessages.conversationId, answer.conversationId),
        lte(chatMessages.createdAt, answer.createdAt),
      ),
    )
    .orderBy(asc(chatMessages.createdAt))
    .all()
    .filter((t): t is { role: "user" | "assistant"; content: string } => t.role === "user" || t.role === "assistant")
    .map((t) => ({ role: t.role, content: t.role === "assistant" ? forModel(t.content) : t.content }));

  try {
    const { brief: facts } = await chatContext(student, undefined);
    const { apiKey, model } = resolveGemini(student.id);
    const brief = await withAiScope({ studentId: student.id, feature: "brief" }, () =>
      draftHandoffBrief(
        { topic: String(input.topic).slice(0, 120), turns, facts: buildBrief(facts) },
        { client: createGeminiClient(apiKey!), model },
      ),
    );
    recordUse(db, student.id, "advisor-brief");
    return { ok: true, brief, booking };
  } catch (error) {
    return fail(error instanceof HandoffError ? error.message : "Drafting the brief failed. Try again.");
  }
}
