/**
 * A tiny Google Gemini client (REST, no SDK) for structured JSON answers on the free tier: reading PDFs, and
 * the optional plan wording and study steps.
 *
 * The interface is what the readers and the planner depend on, so tests can stub it. Errors are
 * GeminiApiError with a status and no key or response text in the message.
 */

import { z } from "zod";
import { keyWasRejected } from "./usage-scope";

export const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

export class GeminiApiError extends Error {
  /** HTTP status, or 0 for a network failure, -1 for a timeout. */
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "GeminiApiError";
  }
}

export interface GenerateJsonRequest {
  model: string;
  system: string;
  userText: string;
  /** The document to read; left out for text-only requests (plan wording, study steps). */
  pdf?: Uint8Array;
  /** What `pdf` holds. Left out it is a PDF; a screenshot reader passes "image/png", "image/jpeg" or "image/webp". */
  fileMime?: string;
  /** JSON Schema for the response (see toGeminiSchema). */
  schema: unknown;
  maxOutputTokens: number;
  timeoutMs?: number;
}

export interface GenerateJsonResult {
  /** The model's JSON text, or null if it produced none (blocked or empty). */
  text: string | null;
  /** "STOP", "MAX_TOKENS", "SAFETY", … */
  finishReason: string | null;
  /** True when the prompt itself was refused. */
  blocked: boolean;
}

export interface GeminiClient {
  generateJson(req: GenerateJsonRequest): Promise<GenerateJsonResult>;
}

/** A zod schema as the JSON Schema Gemini accepts (it rejects the "$schema" key). */
export function toGeminiSchema(schema: z.ZodType): unknown {
  const json = z.toJSONSchema(schema, { io: "output" }) as Record<string, unknown>;
  delete json.$schema;
  return json;
}

export interface GeminiClientOptions {
  /** Tried once more, after the retries, when the first model keeps failing on Google's side (5xx) or isn't found. */
  fallbackModel?: string;
  /** Waits between attempts; replaced in tests. */
  sleep?: (ms: number) => Promise<void>;
}

/** Waits before the 2nd and 3rd attempt. */
const RETRY_DELAYS_MS = [2_000, 6_000];

/** Google's side is busy or briefly down (or the network blipped): worth another try. Timeouts are not retried. */
export function isTransient(error: unknown): boolean {
  return error instanceof GeminiApiError && (error.status === 0 || error.status === 429 || error.status >= 500);
}

export function createGeminiClient(apiKey: string, options: GeminiClientOptions = {}): GeminiClient {
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const once = createOnce(apiKey);
  return {
    async generateJson(req) {
      const withRetries = async (r: GenerateJsonRequest) => {
        for (let attempt = 0; ; attempt++) {
          try {
            return await once(r);
          } catch (error) {
            if (!isTransient(error) || attempt >= RETRY_DELAYS_MS.length) throw error;
            await sleep(RETRY_DELAYS_MS[attempt]);
          }
        }
      };
      try {
        return await withRetries(req);
      } catch (error) {
        const fb = options.fallbackModel;
        const worth = error instanceof GeminiApiError && (error.status >= 500 || error.status === 404);
        if (!fb || fb === req.model || !worth) throw error;
        return withRetries({ ...req, model: fb });
      }
    },
  };
}

function createOnce(apiKey: string) {
  return {
    async generateJson(req: GenerateJsonRequest): Promise<GenerateJsonResult> {
      const body = {
        systemInstruction: { parts: [{ text: req.system }] },
        contents: [
          {
            role: "user",
            parts: [
              ...(req.pdf
                ? [
                    {
                      inlineData: {
                        mimeType: req.fileMime ?? "application/pdf",
                        data: Buffer.from(req.pdf).toString("base64"),
                      },
                    },
                  ]
                : []),
              { text: req.userText },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          responseJsonSchema: req.schema,
          maxOutputTokens: req.maxOutputTokens,
          temperature: 0,
        },
      };
      const json = await call(
        apiKey,
        `/models/${encodeURIComponent(req.model)}:generateContent`,
        { method: "POST", body: JSON.stringify(body) },
        req.timeoutMs ?? 5 * 60_000,
      );
      const data = json as {
        promptFeedback?: { blockReason?: string };
        candidates?: { finishReason?: string; content?: { parts?: { text?: string }[] } }[];
      };
      const candidate = data.candidates?.[0];
      const text = candidate?.content?.parts?.map((p) => p.text ?? "").join("") || null;
      return {
        text,
        finishReason: candidate?.finishReason ?? null,
        blocked: !!data.promptFeedback?.blockReason,
      };
    },
  }.generateJson;
}

export interface ToolCallRequest {
  model: string;
  system: string;
  turns: ChatTurn[];
  tools: { name: string; description: string; parameters: unknown }[];
  maxOutputTokens?: number;
  timeoutMs?: number;
}

/**
 * One non-streaming call that lets the model ask for tools. Returns the calls it asked for (none when it needs no
 * calculation). Throws GeminiApiError like the other calls.
 */
export async function callGeminiTools(
  apiKey: string,
  req: ToolCallRequest,
): Promise<{ calls: { name: string; args: Record<string, unknown> }[] }> {
  const body = {
    systemInstruction: { parts: [{ text: req.system }] },
    contents: req.turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
    tools: [{ functionDeclarations: req.tools }],
    toolConfig: { functionCallingConfig: { mode: "AUTO" } },
    generationConfig: { maxOutputTokens: req.maxOutputTokens ?? 600, temperature: 0 },
  };
  const json = (await call(
    apiKey,
    `/models/${encodeURIComponent(req.model)}:generateContent`,
    { method: "POST", body: JSON.stringify(body) },
    req.timeoutMs ?? 20_000,
  )) as {
    candidates?: { content?: { parts?: { functionCall?: { name?: string; args?: Record<string, unknown> } }[] } }[];
  };
  const parts = json.candidates?.[0]?.content?.parts ?? [];
  const calls = parts
    .filter((p) => p.functionCall?.name)
    .map((p) => ({ name: p.functionCall!.name as string, args: p.functionCall!.args ?? {} }));
  return { calls };
}

export interface EmbedRequest {
  model: string;
  texts: string[];
  /** Passages being stored, or a question being searched with; Google tunes the vectors for each. */
  task: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";
  /** Shorter vectors take less room; Google allows 128 to 3072. */
  dimensions: number;
  timeoutMs?: number;
}

/** Google takes at most 100 texts in one batch request. */
export const EMBED_BATCH = 100;

/**
 * Turns texts into vectors (one per text, in order, scaled to length 1 so a dot product is the cosine). Sends them in
 * batches of EMBED_BATCH. Throws GeminiApiError like the other calls.
 */
export async function embedTexts(apiKey: string, req: EmbedRequest): Promise<Float32Array[]> {
  const out: Float32Array[] = [];
  for (let i = 0; i < req.texts.length; i += EMBED_BATCH) {
    const batch = req.texts.slice(i, i + EMBED_BATCH);
    const body = {
      requests: batch.map((text) => ({
        model: `models/${req.model}`,
        content: { parts: [{ text }] },
        taskType: req.task,
        outputDimensionality: req.dimensions,
      })),
    };
    const json = (await call(
      apiKey,
      `/models/${encodeURIComponent(req.model)}:batchEmbedContents`,
      { method: "POST", body: JSON.stringify(body) },
      req.timeoutMs ?? 60_000,
    )) as { embeddings?: { values?: number[] }[] };
    const got = json.embeddings ?? [];
    if (got.length !== batch.length) throw new GeminiApiError("Gemini sent the wrong number of vectors.", 200);
    for (const e of got) out.push(unitVector(e.values ?? []));
    // Embedding responses carry no token counts; about 4 characters a token is Google's own rule of thumb.
    const chars = batch.reduce((n, t) => n + t.length, 0);
    noteUsage({ model: req.model, promptTokens: Math.ceil(chars / 4), outputTokens: 0, thinkingTokens: 0 });
  }
  return out;
}

/** Scales a vector to length 1 (Google only does this itself at the full 3072 size). */
export function unitVector(values: number[]): Float32Array {
  const v = Float32Array.from(values);
  let sum = 0;
  for (const x of v) sum += x * x;
  const len = Math.sqrt(sum);
  if (len > 0) for (let i = 0; i < v.length; i++) v[i] /= len;
  return v;
}

/** Lists one model: the cheap call used to check a pasted key. Throws GeminiApiError. */
export async function probeGeminiKey(apiKey: string): Promise<void> {
  await call(apiKey, "/models?pageSize=1", { method: "GET" }, 20_000);
}

/** Told how each Gemini call went (set once at start-up); the client itself knows nothing about the database. */
export type GeminiObserver = (e: { source: string; ok: boolean; detail?: string }) => void;
// Kept on globalThis: start-up code (instrumentation) is bundled apart from pages and routes, so a plain module variable
// set there would be a different copy from the one the chat's calls read.
const shared = globalThis as unknown as {
  __geminiObserver?: GeminiObserver | null;
  __geminiUsage?: GeminiUsageObserver | null;
};
export function setGeminiObserver(fn: GeminiObserver | null): void {
  shared.__geminiObserver = fn;
}
function note(source: string, ok: boolean, detail?: string) {
  try {
    shared.__geminiObserver?.({ source, ok, detail });
  } catch {
    // Observing must never break a call.
  }
}

/** The tokens one call used, as Google counted them (for the cost meter). */
export interface GeminiUsage {
  model: string;
  promptTokens: number;
  /** The answer itself, not counting thinking. */
  outputTokens: number;
  thinkingTokens: number;
}
/** Told the tokens each call used (set once at start-up, like the observer above). */
export type GeminiUsageObserver = (u: GeminiUsage) => void;
export function setGeminiUsageObserver(fn: GeminiUsageObserver | null): void {
  shared.__geminiUsage = fn;
}
export function noteUsage(u: GeminiUsage): void {
  if (u.promptTokens + u.outputTokens + u.thinkingTokens <= 0) return;
  try {
    shared.__geminiUsage?.(u);
  } catch {
    // Metering must never break a call.
  }
}

type UsageMetadata = { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };

/** A response's usageMetadata as a GeminiUsage; null when the response has none. */
export function readUsage(model: string, json: unknown): GeminiUsage | null {
  const m = (json as { usageMetadata?: UsageMetadata } | null)?.usageMetadata;
  if (!m) return null;
  return {
    model,
    promptTokens: m.promptTokenCount ?? 0,
    outputTokens: m.candidatesTokenCount ?? 0,
    thinkingTokens: m.thoughtsTokenCount ?? 0,
  };
}

/** "/models/gemini-3.6-flash:generateContent" → "gemini-3.6-flash". */
function modelFromPath(path: string): string | null {
  const m = /^\/models\/([^:?]+):/.exec(path);
  return m ? decodeURIComponent(m[1]) : null;
}

async function call(apiKey: string, path: string, init: RequestInit, timeoutMs: number): Promise<unknown> {
  const isKeyCheck = path.startsWith("/models?"); // checking a pasted key says nothing about the site
  let res: Response;
  try {
    res = await fetch(`${GEMINI_BASE_URL}${path}`, {
      ...init,
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    if (!isKeyCheck) note("generate", false, timedOut ? "timed out" : "unreachable");
    throw new GeminiApiError(timedOut ? "Gemini timed out." : "Couldn't reach Gemini.", timedOut ? -1 : 0);
  }
  if (!res.ok) {
    if (!isKeyCheck) note("generate", false, `status ${res.status}`);
    if (!isKeyCheck && (res.status === 401 || res.status === 403)) keyWasRejected();
    throw new GeminiApiError(`Gemini returned an error (${res.status}).`, res.status);
  }
  try {
    const body = await res.json();
    if (!isKeyCheck) note("generate", true);
    const model = modelFromPath(path);
    const usage = model ? readUsage(model, body) : null;
    if (usage) noteUsage(usage);
    return body;
  } catch {
    if (!isKeyCheck) note("generate", false, "unreadable response");
    throw new GeminiApiError("Gemini sent an unreadable response.", res.status);
  }
}

/** Map a Gemini failure to a message safe to show and store (no key, no response text). */
export function describeGeminiError(error: unknown, what = "the document", action = "Reading"): string {
  if (!(error instanceof GeminiApiError)) return `${action} ${what} failed unexpectedly. Try again.`;
  switch (error.status) {
    case -1:
      return `${action} ${what} timed out. Try again.`;
    case 0:
      return "Couldn't reach Google. Check your internet connection.";
    case 400:
      return `Gemini couldn't process ${what} (it may be encrypted, corrupted or too long), or the key isn't valid.`;
    case 401:
    case 403:
      return "Google turned down your AI key. Paste a new one in Settings → Advanced → Your own AI key.";
    case 404:
      return "The Gemini model this app is set to use wasn't found.";
    case 429:
      return "Google's free-tier limit was hit. Wait a minute (or until tomorrow if it's the daily limit) and try again.";
    default:
      return error.status >= 500
        ? "Google is busy right now. We tried a few times; try again in a minute."
        : `Google returned an error (${error.status}).`;
  }
}

// ---------------------------------------------------------------------------
// Streaming plain text (the Advisor chat)
// ---------------------------------------------------------------------------

export interface ChatTurn {
  role: "user" | "model";
  text: string;
}

export interface StreamTextRequest {
  model: string;
  system: string;
  /** The conversation so far, oldest first, ending with the student's new question. */
  turns: ChatTurn[];
  maxOutputTokens: number;
  temperature?: number;
  /** Stops the request (the student pressed Stop, or closed the page). */
  signal?: AbortSignal;
  timeoutMs?: number;
}

/** What one server-sent event from :streamGenerateContent carries. */
export interface StreamChunk {
  text: string;
  finishReason: string | null;
  blocked: boolean;
}

/**
 * Splits a buffer of server-sent events into the complete `data:` payloads and the unfinished rest. Gemini sends one
 * JSON object per event, events separated by a blank line.
 */
export function splitSseEvents(buffer: string): { events: string[]; rest: string } {
  const normalized = buffer.replace(/\r\n/g, "\n");
  const parts = normalized.split("\n\n");
  const rest = parts.pop() ?? "";
  const events = parts
    .map((part) =>
      part
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart())
        .join("\n"),
    )
    .filter((data) => data.length > 0);
  return { events, rest };
}

/** One event's JSON as text and finish state; null when it isn't readable. */
export function parseStreamChunk(data: string): StreamChunk | null {
  let json: unknown;
  try {
    json = JSON.parse(data);
  } catch {
    return null;
  }
  const d = json as {
    promptFeedback?: { blockReason?: string };
    candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
  };
  const candidate = d.candidates?.[0];
  const text =
    candidate?.content?.parts
      ?.filter((p) => !p.thought)
      .map((p) => p.text ?? "")
      .join("") ?? "";
  return { text, finishReason: candidate?.finishReason ?? null, blocked: !!d.promptFeedback?.blockReason };
}

/**
 * Streams a plain-text answer from Gemini, chunk by chunk. Throws GeminiApiError (no key or response text in it) when
 * the request fails before any text arrives.
 */
export async function* streamGeminiText(apiKey: string, req: StreamTextRequest): AsyncGenerator<StreamChunk> {
  const body = {
    systemInstruction: { parts: [{ text: req.system }] },
    contents: req.turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
    generationConfig: {
      responseMimeType: "text/plain",
      maxOutputTokens: req.maxOutputTokens,
      temperature: req.temperature ?? 0.3,
    },
  };
  const timeout = AbortSignal.timeout(req.timeoutMs ?? 90_000);
  const signal = req.signal ? AbortSignal.any([req.signal, timeout]) : timeout;
  let res: Response;
  try {
    res = await fetch(`${GEMINI_BASE_URL}/models/${encodeURIComponent(req.model)}:streamGenerateContent?alt=sse`, {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      signal,
      cache: "no-store",
    });
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    note("chat", false, timedOut ? "timed out" : "unreachable");
    throw new GeminiApiError(timedOut ? "Gemini timed out." : "Couldn't reach Gemini.", timedOut ? -1 : 0);
  }
  note("chat", res.ok && !!res.body, res.ok ? undefined : `status ${res.status}`);
  if (!res.ok || !res.body) throw new GeminiApiError(`Gemini returned an error (${res.status}).`, res.status);

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  // Each event carries the running token count; the last one seen is what the answer cost (also when stopped early).
  let usage: GeminiUsage | null = null;
  const read = (data: string) => {
    const chunk = parseStreamChunk(data);
    try {
      usage = readUsage(req.model, JSON.parse(data)) ?? usage;
    } catch {
      // Unreadable events are skipped by parseStreamChunk too.
    }
    return chunk;
  };
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const { events, rest } = splitSseEvents(buffer);
      buffer = rest;
      for (const data of events) {
        const chunk = read(data);
        if (chunk) yield chunk;
      }
    }
    const { events } = splitSseEvents(`${buffer}\n\n`);
    for (const data of events) {
      const chunk = read(data);
      if (chunk) yield chunk;
    }
  } finally {
    reader.releaseLock();
    if (usage) noteUsage(usage);
  }
}
