import "server-only";

/**
 * The app's embedder for the Advisor's search: Gemini embeddings at 768 numbers per passage (plenty for search, a
 * quarter of the full size), with the tokens filed under "embed" for the cost meter.
 */

import { embedTexts } from "@/shared/gemini/client";
import { currentAiScope, withAiScope } from "@/shared/gemini/usage-scope";
import { serverEnv } from "@/shared/lib/env";
import type { Embedder } from "./store";

export const EMBED_DIMENSIONS = 768;

export function embedModel(): string {
  return serverEnv().geminiEmbedModel;
}

export function embedderFor(apiKey: string): Embedder {
  const model = embedModel();
  return (texts, task) =>
    withAiScope({ ...currentAiScope(), feature: "embed" }, () =>
      embedTexts(apiKey, { model, texts, task, dimensions: EMBED_DIMENSIONS }),
    );
}
