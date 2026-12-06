import Anthropic from "@anthropic-ai/sdk";

export type VerifyResult = { ok: true } | { ok: false; message: string };

/** The one call used to test a key: it lists models, which is free and needs no credit. */
export interface KeyProbe {
  models: { list: (params?: { limit?: number }) => PromiseLike<unknown> };
}

/**
 * Asks Anthropic whether the key works before it is saved, so a typo fails here and not on the first
 * 10 MB upload. Messages never contain the key or the SDK's own error text.
 */
export async function verifyClaudeKey(
  apiKey: string,
  makeClient: (apiKey: string) => KeyProbe = (k) => new Anthropic({ apiKey: k, maxRetries: 1, timeout: 20_000 }),
): Promise<VerifyResult> {
  try {
    await makeClient(apiKey).models.list({ limit: 1 });
    return { ok: true };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError)
      return { ok: false, message: "Anthropic rejected that key. Copy it again from the console." };
    if (error instanceof Anthropic.PermissionDeniedError)
      return { ok: false, message: "That key isn't allowed to use the API. Check it in the Anthropic console." };
    if (error instanceof Anthropic.APIConnectionError)
      return { ok: false, message: "Couldn't reach Anthropic to check the key. Try again in a moment." };
    return { ok: false, message: "Anthropic couldn't check the key right now. Try again in a moment." };
  }
}
