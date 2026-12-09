import { GeminiApiError, probeGeminiKey } from "./client";

export type VerifyResult = { ok: true } | { ok: false; message: string };

/**
 * Asks Google whether the key works before it is saved, so a typo fails here and not on the first upload.
 * Messages never contain the key or Google's own error text.
 */
export async function verifyGeminiKey(
  apiKey: string,
  probe: (apiKey: string) => Promise<void> = probeGeminiKey,
): Promise<VerifyResult> {
  try {
    await probe(apiKey);
    return { ok: true };
  } catch (error) {
    const status = error instanceof GeminiApiError ? error.status : -2;
    if (status === 400 || status === 401 || status === 403)
      return {
        ok: false,
        message:
          "Google rejected that key. Copy it again from Google AI Studio (Create API key, then the copy button), or make a new one.",
      };
    if (status === 0 || status === -1)
      return { ok: false, message: "Couldn't reach Google to check the key. Try again in a moment." };
    return { ok: false, message: "Google couldn't check the key right now. Try again in a moment." };
  }
}
