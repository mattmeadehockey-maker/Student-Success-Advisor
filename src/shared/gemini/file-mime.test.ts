import { afterEach, describe, expect, it, vi } from "vitest";
import { createGeminiClient } from "./client";

const ok = { candidates: [{ finishReason: "STOP", content: { parts: [{ text: "{}" }] } }] };
const req = { model: "m", system: "s", userText: "u", schema: {}, maxOutputTokens: 10, pdf: new Uint8Array([1, 2, 3]) };

afterEach(() => vi.unstubAllGlobals());

async function sentMime(extra: { fileMime?: string }): Promise<string> {
  const f = vi.fn().mockResolvedValue(new Response(JSON.stringify(ok), { status: 200 }));
  vi.stubGlobal("fetch", f);
  await createGeminiClient("k").generateJson({ ...req, ...extra });
  const body = JSON.parse((f.mock.calls[0][1] as { body: string }).body);
  return body.contents[0].parts[0].inlineData.mimeType;
}

describe("file type sent to Gemini", () => {
  it("is a PDF unless the caller says otherwise", async () => {
    expect(await sentMime({})).toBe("application/pdf");
  });
  it("is the screenshot's type when given", async () => {
    expect(await sentMime({ fileMime: "image/png" })).toBe("image/png");
  });
});
