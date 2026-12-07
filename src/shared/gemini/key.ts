/** Checks the Gemini API key a student pastes. Pure: the shape check here, the live check in ./verify.ts. */

export type GeminiKeyCheck = { ok: true; key: string } | { ok: false; message: string };

export function checkGeminiKey(raw: string): GeminiKeyCheck {
  const key = raw.trim().replace(/^["']+|["']+$/g, "");
  if (!key) return { ok: false, message: "Paste your Gemini API key." };
  if (/\s/.test(key)) return { ok: false, message: "A key has no spaces. Copy it again from Google AI Studio." };
  // Google has used more than one key format (older ones start with AIza), so only rule out the obvious mistakes
  // and let Google's own check in ./verify.ts decide.
  if (/^sk-/.test(key) || !/^[\w.~+/=-]{20,200}$/.test(key))
    return { ok: false, message: "That doesn't look like a Google AI Studio key. Copy it again from AI Studio." };
  return { ok: true, key };
}
