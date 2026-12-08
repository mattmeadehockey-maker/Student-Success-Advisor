/** The saved thread as Gemini's turns. Pure. */

import type { ChatTurn } from "@/shared/gemini/client";
import type { ChatMessage } from "../data/messages";
import { forModel } from "./prompt";

/**
 * Earlier messages plus the new question, oldest first. Back-to-back messages from the same side (a question whose
 * answer failed) are joined, and the thread always starts with the student.
 */
export function toTurns(history: readonly Pick<ChatMessage, "role" | "content">[], question: string): ChatTurn[] {
  const turns: ChatTurn[] = [];
  for (const m of [...history, { role: "user" as const, content: question }]) {
    const role = m.role === "assistant" ? "model" : "user";
    const last = turns.at(-1);
    if (last && last.role === role) last.text += `\n\n${m.role === "assistant" ? forModel(m.content) : m.content}`;
    else if (turns.length > 0 || role === "user")
      turns.push({ role, text: m.role === "assistant" ? forModel(m.content) : m.content });
  }
  return turns;
}
