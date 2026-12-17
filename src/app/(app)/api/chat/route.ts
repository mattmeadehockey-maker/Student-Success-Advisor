import { chatContext, courseSemester } from "@/features/chat/data/context";
import {
  addChatMessage,
  createConversation,
  getConversation,
  HISTORY_FOR_MODEL,
  listChat,
  MAX_QUESTION_LENGTH,
} from "@/features/chat/data/messages";
import { parseVisit, pickForVisit, VISIT_COOKIE } from "@/features/chat/lib/visit";
import { isAnyDemoActive } from "@/shared/data/demo";
import { demoAnswer } from "@/features/chat/lib/demo-answer";
import { cookies } from "next/headers";
import { buildBrief, type BriefInput } from "@/features/chat/lib/brief";
import { suggestCourseQuestions, suggestQuestions } from "@/features/chat/lib/suggestions";
import { ensureIndex } from "@/features/chat/data/index-sync";
import {
  CHAT_MAX_OUTPUT_TOKENS,
  chatSystemPrompt,
  checkTail,
  refsTail,
  type SourceLine,
} from "@/features/chat/lib/prompt";
import { unbackedNumbers } from "@/features/chat/lib/number-check";
import { logHealth } from "@/shared/health/log";
import { hybridSearch } from "@/shared/knowledge/store";
import { embedderFor, embedModel } from "@/shared/knowledge/embedder";
import { searchQueryFor, REWRITE_SCHEMA } from "@/features/chat/lib/search-query";
import { makeReranker, RERANK_SCHEMA } from "@/features/chat/lib/rerank";
import { toTurns } from "@/features/chat/lib/turns";
import { getCurrentStudent } from "@/shared/data/courses";
import type { Student } from "@/shared/db/schema";
import { db } from "@/shared/db/client";
import {
  callGeminiTools,
  createGeminiClient,
  describeGeminiError,
  toGeminiSchema,
  GeminiApiError,
  streamGeminiText,
  type StreamChunk,
} from "@/shared/gemini/client";
import { runTool, TOOLS } from "@/features/chat/lib/tools";
import { claimAi, geminiConfigured, resolveGemini } from "@/shared/gemini/config";
import { singleSemesterId } from "@/shared/semester/choice";
import { getSemesterChoice } from "@/shared/semester/server";
import { recordUse } from "@/shared/usage/usage";
import { enterAiScope, withAiScope } from "@/shared/gemini/usage-scope";

/** The model the chat prefers; GEMINI_CHAT_MODEL overrides it. */
const CHAT_MODEL = process.env.GEMINI_CHAT_MODEL?.trim() || "gemini-3.6-flash";

const NO_ANSWER = "I can't help with that one. Try asking about your courses, grades or GPA.";

const fail = (message: string, status: number) =>
  Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });

function chatError(error: unknown): string {
  if (error instanceof GeminiApiError && error.status === 400)
    return "Gemini couldn't answer that. Try rephrasing it, or check your key in Settings → Advanced.";
  return describeGeminiError(error, "your answer", "Getting");
}

const text = (v: unknown) => (typeof v === "string" && v ? v : undefined);

/**
 * The grade-engine calculations a question needs, as text lines for the answer's prompt. A short model pass picks which
 * tools to run; it is told today's date and the course the student is looking at, so "what if I get 90 on the final?"
 * on a course page works without naming the course. Any failure means "no calculations" (the answer goes ahead without
 * them) and is counted in the health log, so a broken planner shows up instead of silently making answers vaguer.
 */
async function planCalculations(
  studentId: string,
  apiKey: string,
  model: string,
  brief: BriefInput,
  history: ReturnType<typeof listChat>,
  question: string,
): Promise<string[]> {
  if (brief.courses.length === 0) return [];
  const focus = brief.focusCourseId ? brief.courses.find((c) => c.id === brief.focusCourseId) : undefined;
  try {
    const planned = await withAiScope({ studentId, feature: "chat-tools" }, () =>
      callGeminiTools(apiKey, {
        model,
        system:
          "You decide whether exact grade calculations are needed to answer the student's latest question. Call a tool for what-ifs, needed averages or best-possible-grade questions about a course (course_status, required_average, what_if), for GPA questions (gpa_what_if for chosen letters, semester_projection for where the GPA could end), for drop-lowest questions (drop_effect), and for what is due soon (next_due). A question about a course may need more than one tool, for example what_if and required_average together. Otherwise reply with nothing. " +
          (focus
            ? `The student is looking at ${focus.code} right now; a question that names no course means this one. `
            : "") +
          "Courses: " +
          brief.courses.map((c) => c.code).join(", "),
        turns: toTurns(history.slice(-4), question),
        tools: TOOLS,
      }),
    );
    return planned.calls.slice(0, 4).map((c) =>
      runTool(c.name, c.args, brief.courses, {
        now: brief.now,
        timeZone: brief.timeZone,
        scaleRows: brief.scaleRows,
      }),
    );
  } catch {
    logHealth(db, { kind: "ai", ok: true, source: "advisor-tools-fail" });
    return [];
  }
}

/**
 * Which facts to answer from. A course page's chat (courseId) uses that course's semester, and only when the course is
 * the student's own; otherwise the semester asked for, or the newest one with courses.
 */
function scopeFor(studentId: string, semesterId: string | undefined, courseId: string | undefined) {
  const course = courseId ? courseSemester(studentId, courseId) : null;
  return course ? { semesterId: course.semesterId ?? semesterId, courseId } : { semesterId, courseId: undefined };
}

/**
 * The pop-up chat's opening data: one suggested question for this visit (that course's, on a course page), the
 * student's first name, whether a key is set, and the stale-grades note. The pop-up always starts a fresh chat, so no
 * old messages come back. Query: ?courseId=…&semester=… (the semester falls back to the student's saved choice).
 */
export async function GET(request: Request) {
  const student = await getCurrentStudent();
  const params = new URL(request.url).searchParams;
  const chosen = singleSemesterId(await getSemesterChoice(Object.fromEntries(params.entries())));
  const scope = scopeFor(student.id, chosen, text(params.get("courseId")));
  const [{ suggestions, staleNote, semesterId }, demo, jar] = await Promise.all([
    chatContext(student, scope.semesterId),
    isAnyDemoActive(),
    cookies(),
  ]);
  const visit = parseVisit(jar.get(VISIT_COOKIE)?.value);
  const list = scope.courseId
    ? suggestCourseQuestions(suggestions, scope.courseId)
    : suggestQuestions(demo ? { ...suggestions, office: true } : suggestions);
  return Response.json(
    {
      suggestion: pickForVisit(list, visit),
      visit,
      firstName: demo ? null : student.firstName,
      keySet: demo || geminiConfigured(student.id),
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
 * Body: { question: string, conversationId?: string, semesterId?: string, courseId?: string }. With no conversationId
 * a new chat is started once Gemini begins answering; its id comes back in the X-Conversation-Id header either way.
 */
export async function POST(request: Request) {
  // Only this site's own pages may post here (the session cookie alone isn't proof the student asked).
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) return fail("Not allowed.", 403);

  const student = await getCurrentStudent();
  let body: { question?: unknown; semesterId?: unknown; courseId?: unknown; conversationId?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail("Couldn't read the question.", 400);
  }
  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (!question) return fail("Type a question first.", 400);
  if (question.length > MAX_QUESTION_LENGTH)
    return fail(`Keep questions under ${MAX_QUESTION_LENGTH.toLocaleString()} characters.`, 400);

  // In a demo there is no key: the answer is worked out from the demo's own numbers (see demo-answer.ts).
  if (await isAnyDemoActive()) return demoReply(student, question, body, request);

  const gemini = resolveGemini(student.id);
  if (!gemini.apiKey)
    return fail(
      gemini.blocked ??
        "The Advisor isn't switched on for your account yet. Add a free Google key in Settings → Advanced.",
      400,
    );
  const claim = claimAi(student.id, "chat");
  if (!claim.ok) return fail(claim.message, 429);
  // Every Gemini call from here on (and in the stream below) is metered as this student's chat.
  enterAiScope({ studentId: student.id, feature: "chat" });
  const apiKey = gemini.apiKey;

  // The model sees only the chat being asked in. A chat that isn't the student's is refused outright.
  const askedIn = text(body.conversationId);
  if (askedIn && !getConversation(db, student.id, askedIn))
    return fail("That chat wasn't found. Start a new one.", 404);
  const history = askedIn ? listChat(db, student.id, askedIn, HISTORY_FOR_MODEL) : [];
  const scope = scopeFor(student.id, text(body.semesterId), text(body.courseId));
  const { brief } = await chatContext(student, scope.semesterId);
  brief.focusCourseId = scope.courseId ?? null;
  const stop = new AbortController();
  request.signal.addEventListener("abort", () => stop.abort());
  // Exact numbers: a quick pass lets the model ask the grade engine for what-ifs and needed averages, so the answer
  // quotes real calculations. It needs nothing from the search, so it runs while the search does.
  const calculationsPromise = planCalculations(student.id, apiKey, gemini.model, brief, history, question);
  // Passages that may help: the student's syllabi, notes, to-dos, older courses and chats, and the school library.
  // Searched by keyword and by meaning; a short follow-up ("what about the final?") is first rewritten to stand alone.
  await ensureIndex(student, askedIn, apiKey);
  const rewriter = createGeminiClient(apiKey);
  const searchText = await searchQueryFor(question, history, (system, userText) =>
    withAiScope({ studentId: student.id, feature: "chat-rewrite" }, async () => {
      const r = await rewriter.generateJson({
        model: gemini.model,
        system,
        userText,
        schema: toGeminiSchema(REWRITE_SCHEMA),
        maxOutputTokens: 120,
        timeoutMs: 6_000,
      });
      return r.text;
    }),
  );
  // A cheap second pass picks the 8 passages that best answer it from ~24 candidates (falls back to the first pass).
  const rerank = makeReranker((system, userText) =>
    withAiScope({ studentId: student.id, feature: "chat-rerank" }, async () => {
      const r = await rewriter.generateJson({
        model: gemini.model,
        system,
        userText,
        schema: toGeminiSchema(RERANK_SCHEMA),
        maxOutputTokens: 80,
        timeoutMs: 6_000,
      });
      return r.text;
    }),
  );
  const hits = await hybridSearch(db, student.id, searchText, {
    courseId: scope.courseId,
    limit: 8,
    embed: embedderFor(apiKey),
    model: embedModel(),
    rerank,
  });
  // A search that finds nothing is counted (never the question) so the Admin page can show how often search misses.
  if (hits.length === 0) logHealth(db, { kind: "ai", ok: true, source: "advisor-miss" });
  const sources: SourceLine[] = hits.map((h, i) => ({ tag: `S${i + 1}`, title: h.title, text: h.text }));
  const known = Object.fromEntries(hits.map((h, i) => [`S${i + 1}`, { title: h.title, href: h.href }]));
  const calculations = await calculationsPromise;
  const briefText = buildBrief(brief);
  const system = chatSystemPrompt(briefText, sources, calculations);
  const turns = toTurns(history, question);
  const open = (model: string) =>
    streamGeminiText(apiKey, {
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
        ![400, 403, 404, 429, 500, 503, 504].includes(error.status)
      )
        throw error;
      chunks = open(gemini.model);
      first = await chunks.next();
    }
  } catch (error) {
    return fail(chatError(error), 502);
  }
  // Saved only once Gemini has started answering, so a failed try can simply be sent again.
  const conversationId = askedIn ?? createConversation(db, student.id, { question, courseId: scope.courseId ?? null });
  addChatMessage(db, student.id, conversationId, "user", question);
  recordUse(db, student.id, "chat");

  let answer = "";
  const save = () => {
    const text = answer.trim();
    if (text) addChatMessage(db, student.id, conversationId, "assistant", text);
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
        // Numbers that nothing in the data backs get a quiet "double-check" mark; only the count is kept.
        const unbacked = unbackedNumbers(answer, [
          briefText,
          ...calculations,
          ...sources.map((s) => s.text),
          question,
          ...history.map((m) => m.content),
        ]);
        if (unbacked.length > 0) {
          logHealth(db, { kind: "ai", ok: true, source: "advisor-unbacked" });
          const mark = checkTail(unbacked);
          answer += mark;
          controller.enqueue(encoder.encode(mark));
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
      "X-Conversation-Id": conversationId,
    },
  });
}

/** The demo's answer: saved like a real one and streamed in small pieces, so it reads like the real thing. */
async function demoReply(
  student: Student,
  question: string,
  body: { semesterId?: unknown; courseId?: unknown; conversationId?: unknown },
  request: Request,
): Promise<Response> {
  const askedIn = text(body.conversationId);
  if (askedIn && !getConversation(db, student.id, askedIn))
    return fail("That chat wasn't found. Start a new one.", 404);
  const scope = scopeFor(student.id, text(body.semesterId), text(body.courseId));
  const { brief } = await chatContext(student, scope.semesterId);
  const answer = demoAnswer(question, brief);
  const conversationId = askedIn ?? createConversation(db, student.id, { question, courseId: scope.courseId ?? null });
  addChatMessage(db, student.id, conversationId, "user", question);
  addChatMessage(db, student.id, conversationId, "assistant", answer);

  const encoder = new TextEncoder();
  const pieces = answer.match(/\S+\s*/g) ?? [answer];
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      for (let i = 0; i < pieces.length; i += 3) {
        if (request.signal.aborted) break;
        controller.enqueue(encoder.encode(pieces.slice(i, i + 3).join("")));
        await new Promise((r) => setTimeout(r, 30));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Conversation-Id": conversationId,
    },
  });
}
