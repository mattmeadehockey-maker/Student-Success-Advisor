import { db } from "@/shared/db/client";
import type { Student } from "@/shared/db/schema";
import { isDemoActive } from "@/shared/data/demo";
import { geminiConfigured } from "@/shared/gemini/config";
import { chatContext } from "../data/context";
import { listChat, MAX_QUESTION_LENGTH } from "../data/messages";
import { suggestQuestions } from "../lib/suggestions";
import { ChatView } from "./chat-view";

/** Loads the saved conversation and the empty-screen questions, then hands over to the client chat. */
export async function ChatPage({ student, semesterId }: { student: Student; semesterId?: string }) {
  const [{ suggestions, staleNote }, demo] = await Promise.all([chatContext(student, semesterId), isDemoActive()]);
  return (
    <ChatView
      firstName={demo ? null : student.firstName}
      initial={listChat(db, student.id)}
      suggestions={suggestQuestions(suggestions)}
      semesterId={semesterId}
      keySet={geminiConfigured(student.id)}
      staleNote={staleNote}
      maxLength={MAX_QUESTION_LENGTH}
    />
  );
}

export function ChatPageSkeleton() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 pb-[8vh]">
      <div className="size-11 animate-pulse rounded-full bg-muted" />
      <div className="h-8 w-80 max-w-full animate-pulse rounded-lg bg-muted" />
      <div className="h-[4.5rem] w-full max-w-2xl animate-pulse rounded-[28px] bg-muted" />
    </div>
  );
}
