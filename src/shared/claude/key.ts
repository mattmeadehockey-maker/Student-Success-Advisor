/** Checks the Claude API key a student pastes. Pure: the shape check here, the live check in ./verify.ts. */

export type ClaudeKeyCheck = { ok: true; key: string } | { ok: false; message: string };

export function checkClaudeKey(raw: string): ClaudeKeyCheck {
  const key = raw.trim().replace(/^["']+|["']+$/g, "");
  if (!key) return { ok: false, message: "Paste your Claude API key." };
  if (/\s/.test(key)) return { ok: false, message: "A key has no spaces. Copy it again from the Anthropic console." };
  if (!key.startsWith("sk-ant-") || key.length < 20 || key.length > 300)
    return { ok: false, message: "That doesn't look like an Anthropic API key (it starts with sk-ant-)." };
  return { ok: true, key };
}
