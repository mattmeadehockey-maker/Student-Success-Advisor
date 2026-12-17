import { cookies, headers } from "next/headers";
import { db } from "@/shared/db/client";
import type { Student } from "@/shared/db/schema";
import { isAnyDemoActive } from "@/shared/data/demo";
import { geminiConfigured } from "@/shared/gemini/config";
import { hasAnyFile } from "@/features/files/store";
import { chatContext } from "../data/context";
import { listConversations, MAX_QUESTION_LENGTH } from "../data/messages";
import { greetingParts } from "../lib/greetings";
import { suggestQuestions } from "../lib/suggestions";
import { parseVisit, pickForVisit, VISIT_COOKIE } from "../lib/visit";
import { ChatView } from "./chat-view";
import { ContextPanel } from "./context-panel";

/**
 * Loads this visit's greeting, suggested question (both picked by the visit counter) and the student's chat
 * lists, then hands over to the client chat. No chat is opened: every visit starts on the empty screen.
 */
export async function ChatPage({ student, semesterId }: { student: Student; semesterId?: string }) {
  const [{ brief, suggestions, staleNote }, demo, jar, sent] = await Promise.all([
    chatContext(student, semesterId),
    isAnyDemoActive(),
    cookies(),
    headers(),
  ]);
  // The page moves the counter on as soon as it shows. A redraw after a server action on this page (saving a
  // goal; the session cookie renewal makes Next redraw after every action) is the same visit, so it steps back one.
  const counted = parseVisit(jar.get(VISIT_COOKIE)?.value);
  const visit = sent.has("next-action") ? Math.max(0, counted - 1) : counted;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 lg:flex-row lg:items-start">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <ChatView
          greeting={greetingParts(demo ? null : student.firstName, visit)}
          suggestion={pickForVisit(
            // The demo shows the Advisor as a school's students see it: requirements, classes, add/drop, pass/fail first.
            suggestQuestions(demo ? { ...suggestions, office: true } : suggestions),
            visit,
          )}
          lists={listConversations(db, student.id)}
          visit={visit}
          semesterId={semesterId}
          keySet={demo || geminiConfigured(student.id)}
          filesEmpty={!demo && !hasAnyFile(db, student.id)}
          staleNote={staleNote}
          maxLength={MAX_QUESTION_LENGTH}
        />
      </div>
      <ContextPanel brief={brief} />
    </div>
  );
}

export function ChatPageSkeleton() {
  return (
    <div className="flex flex-1 flex-col items-center gap-6 pt-[6vh]">
      <div className="size-11 animate-pulse rounded-full bg-muted" />
      <div className="h-8 w-80 max-w-full animate-pulse rounded-lg bg-muted" />
      <div className="h-[4.5rem] w-full max-w-2xl animate-pulse rounded-[28px] bg-muted" />
    </div>
  );
}
