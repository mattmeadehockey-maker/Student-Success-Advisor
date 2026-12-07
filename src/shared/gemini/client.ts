/**
 * A tiny Google Gemini client (REST, no SDK) for structured JSON answers on the free tier: reading PDFs, and
 * the optional plan wording and study steps.
 *
 * The interface is what the readers and the planner depend on, so tests can stub it. Errors are
 * GeminiApiError with a status and no key or response text in the message.
 */

import { z } from "zod";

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

export function createGeminiClient(apiKey: string): GeminiClient {
  return {
    async generateJson(req) {
      const body = {
        systemInstruction: { parts: [{ text: req.system }] },
        contents: [
          {
            role: "user",
            parts: [
              ...(req.pdf
                ? [{ inlineData: { mimeType: "application/pdf", data: Buffer.from(req.pdf).toString("base64") } }]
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
  };
}

/** Lists one model: the cheap call used to check a pasted key. Throws GeminiApiError. */
export async function probeGeminiKey(apiKey: string): Promise<void> {
  await call(apiKey, "/models?pageSize=1", { method: "GET" }, 20_000);
}

async function call(apiKey: string, path: string, init: RequestInit, timeoutMs: number): Promise<unknown> {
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
    throw new GeminiApiError(timedOut ? "Gemini timed out." : "Couldn't reach Gemini.", timedOut ? -1 : 0);
  }
  if (!res.ok) throw new GeminiApiError(`Gemini returned an error (${res.status}).`, res.status);
  try {
    return await res.json();
  } catch {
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
      return "Google rejected the API key. Paste a new one in Settings → Links & API connectors.";
    case 404:
      return "The Gemini model this app is set to use wasn't found.";
    case 429:
      return "Google's free-tier limit was hit. Wait a minute (or until tomorrow if it's the daily limit) and try again.";
    default:
      return error.status >= 500
        ? "Google had a temporary problem. Try again."
        : `Google returned an error (${error.status}).`;
  }
}
