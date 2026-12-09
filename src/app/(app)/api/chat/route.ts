import { chatContext, courseSemester } from "@/features/chat/data/context";
import { addChatMessage, HISTORY_FOR_MODEL, listChat, MAX_QUESTION_LENGTH } from "@/features/chat/data/messages";
import { buildBrief } from "@/features/chat/lib/brief";
import { suggestCourseQuestions, suggestQuestions } from "@/features/chat/lib/suggestions";
import { ensureIndex } from "@/features/chat/data/index-sync";
import { CHAT_MAX_OUTPUT_TOKENS, chatSystemPrompt, refsTail, type SourceLine } from "@/features/chat/lib/prompt";
import { logHealth } from "@/shared/health/log";
import { search } from "@/shared/knowledge/store";
import { toTurns } from "@/features/chat/lib/turns";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import {
  callGeminiTools,
  describeGeminiError,
  GeminiApiError,
  streamGeminiText,
  type StreamChunk,
} from "@/shared/gemini/client";
import { runTool, TOOLS } from "@/features/chat/lib/tools";
import { geminiConfigured, resolveGemini } from "@/shared/gemini/config";
import { singleSemesterId } from "@/shared/semester/choice";
import { getSemesterChoice } from "@/shared/semester/server";
import { recordUse } from "@/shared/usage/usage";

/** The model the chat prefers; GEMINI_CHAT_MODEL overrides it. */
const CHAT_MODEL = process.env.GEMINI_CHAT_MODEL?.trim() || "gemini-3.6-flash";

const NO_ANSWER = "I can't help with that one. Try asking about your courses, grades or GPA.";

const fail = (message: string, status: number) =>
  Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });

function chatError(error: unknown): string {
  if (error instanceof GeminiApiError && error.status === 400)
    return "Gemini couldn't answer that. Try rephrasing it, or check your key in Settings → Links & API connectors.";
  return describeGeminiError(error, "your answer", "Getting");
}

const text = (v: unknown) => (typeof v === "string" && v ? v : undefined);

/**
 * Which facts to answer from. A course page's chat (courseId) uses that course's semester, and only when the course is
 * the student's own; otherwise the semester asked for, or the newest one with courses.
 */
function scopeFor(studentId: string, semesterId: string | undefined, courseId: string | undefined) {
  const course = courseId ? courseSemester(studentId, courseId) : null;
  return course ? { semesterId: course.semesterId ?? semesterId, courseId } : { semesterId, courseId: undefined };
}

/**
 * The pop-up chat's opening data: the saved conversation, the suggested questions (that course's, on a course page),
 * whether a key is set, and the stale-grades note. Query: ?courseId=…&semester=… (the semester falls back to the
 * student's saved choice).
 */
export async function GET(request: Request) {
  const student = await getCurrentStudent();
  const params = new URL(request.url).searchParams;
  const chosen = singleSemesterId(await getSemesterChoice(Object.fromEntries(params.entries())));
  const scope = scopeFor(student.id, chosen, text(params.get("courseId")));
  const { suggestions, staleNote, semesterId } = await chatContext(student, scope.semesterId);
  return Response.json(
    {
      messages: listChat(db, student.id),
      suggestions: scope.courseId ? suggestCourseQuestions(suggestions, scope.courseId) : suggestQuestions(suggestions),
      keySet: geminiConfigured(student.id),
      staleNote,
      semesterId: semesterId ?? null,
      courseId: scope.courseId ?? null,
      courseCode: suggestions.courses.find((c) => c.id === scope.courseId)?.code ?? null,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

/**
 * The Advisor chat: saves the student's question, streams Gemini's answer back as plain text, and saves the answer.
 * Body: { question: string, semesterId?: string, courseId?: string }.
 */
export async function POST(request: Request) {
  // Only this site's own pages may post here (the session cookie alone isn't proof the student asked).
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) return fail("Not allowed.", 403);

  const student = await getCurrentStudent();
  let body: { question?: unknown; semesterId?: unknown; courseId?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail("Couldn't read the question.", 400);
  }
  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (!question) return fail("Type a question first.", 400);
  if (question.length > MAX_QUESTION_LENGTH)
    return fail(`Keep questions under ${MAX_QUESTION_LENGTH.toLocaleString()} characters.`, 400);

  const gemini = resolveGemini(student.id);
  if (!gemini.apiKey) return fail("Add a free Gemini API key in Settings → Links & API connectors to use chat.", 400);

  const history = listChat(db, student.id, HISTORY_FOR_MODEL);
  const scope = scopeFor(student.id, text(body.semesterId), text(body.courseId));
  const { brief } = await chatContext(student, scope.semesterId);
  brief.focusCourseId = scope.courseId ?? null;
  const stop = new AbortController();
  request.signal.addEventListener("abort", () => stop.abort());
  // Passages that may help: the student's syllabi, notes, to-dos, older courses and chats, and the school library.
  // A short follow-up ("what about the final?") is searched together with the question before it.
  await ensureIndex(student);
  const lastAsked = [...history].reverse().find((m) => m.role === "user")?.content ?? "";
  const searchText = question.split(/\s+/).length < 8 ? `${question} ${lastAsked}` : question;
  const hits = search(db, student.id, searchText, { courseId: scope.courseId, limit: 8 });
  // A search that finds nothing is counted (never the question) so the Admin page can show how often search misses.
  if (hits.length === 0) logHealth(db, { kind: "ai", ok: true, source: "advisor-miss" });
  const sources: SourceLine[] = hits.map((h, i) => ({ tag: `S${i + 1}`, title: h.title, text: h.text }));
  const known = Object.fromEntries(hits.map((h, i) => [`S${i + 1}`, { title: h.title, href: h.href }]));
  // Exact numbers: a quick first pass lets the model ask the grade engine for what-ifs and needed averages, so the
  // answer quotes real calculations. If it needs none, or the pass fails, the answer simply goes ahead without.
  const calculations: string[] = [];
  if (brief.courses.length > 0) {
    try {
      const planned = await callGeminiTools(gemini.apiKey, {
        model: gemini.model,
        system:
          "You decide whether exact grade calculations are needed to answer the student's latest question. Call a tool for what-ifs, needed averages or best-possible-grade questions about a course. Otherwise reply with nothing. Courses: " +
          brief.courses.map((c) => c.code).join(", "),
        turns: toTurns(history.slice(-4), question),
        tools: TOOLS,
      });
      for (const c of planned.calls.slice(0, 4)) calculations.push(runTool(c.name, c.args, brief.courses));
    } catch {
      // Carry on without calculations.
    }
  }
  const system = chatSystemPrompt(buildBrief(brief), sources, calculations);
  const turns = toTurns(history, question);
  const open = (model: string) =>
    streamGeminiText(gemini.apiKey as string, {
      model,
      system,
      turns,
      maxOutputTokens: CHAT_MAX_OUTPUT_TOKENS,
      signal: stop.signal,
    })[Symbol.asyncIterator]();

  // The chat tries a stronger model first and quietly drops to the app's default if that one isn't available to this
  // key (not found, no access, or out of quota). Wait for the first piece, so a bad key or quota error comes back as
  // an error instead of an empty answer.
  let chunks = open(CHAT_MODEL);
  let first: IteratorResult<StreamChunk>;
  try {
    try {
      first = await chunks.next();
    } catch (error) {
      if (
        CHAT_MODEL === gemini.model ||
        !(error instanceof GeminiApiError) ||
        ![400, 403, 404, 429].includes(error.status)
      )
        throw error;
      chunks = open(gemini.model);
      first = await chunks.next();
    }
  } catch (error) {
    return fail(chatError(error), 502);
  }
  // Saved only once Gemini has started answering, so a failed try can simply be sent again.
  addChatMessage(db, student.id, "user", question);
  recordUse(db, student.id, "chat");

  let answer = "";
  const save = () => {
    const text = answer.trim();
    if (text) addChatMessage(db, student.id, "assistant", text);
  };
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let blocked = false;
      try {
        let step = first;
        while (!step.done) {
          const chunk = step.value;
          if (chunk.blocked || chunk.finishReason === "SAFETY") blocked = true;
          if (chunk.text) {
            answer += chunk.text;
            controller.enqueue(encoder.encode(chunk.text));
          }
          step = await chunks.next();
        }
        if (!answer.trim()) {
          answer = blocked ? NO_ANSWER : "I couldn't come up with an answer. Try asking another way.";
          controller.enqueue(encoder.encode(answer));
        }
        // Tell the screen which sources the answer cited (the markers in the text are only tags).
        const tail = refsTail(answer, known);
        if (tail) {
          answer += tail;
          controller.enqueue(encoder.encode(tail));
        }
        save();
        controller.close();
      } catch (error) {
        // Stopped by the student: keep what was written so far.
        if (stop.signal.aborted) {
          save();
          return;
        }
        const note = `${answer ? "\n\n" : ""}_${chatError(error)}_`;
        answer += note;
        save();
        controller.enqueue(encoder.encode(note));
        controller.close();
      }
    },
    cancel() {
      stop.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
