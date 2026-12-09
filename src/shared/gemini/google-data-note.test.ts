import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { GOOGLE_TERMS_URL } from "./google-data-note";

describe("the free-tier data note", () => {
  it("links to Google's Gemini API terms", () => {
    expect(GOOGLE_TERMS_URL).toBe("https://ai.google.dev/gemini-api/terms");
  });

  it("appears on the key form, the AI key page and the privacy notice, all from the one component", () => {
    for (const file of [
      "src/shared/gemini/gemini-key-form.tsx",
      "src/app/(app)/settings/ai/page.tsx",
      "src/app/privacy/page.tsx",
    ]) {
      const source = fs.readFileSync(file, "utf8");
      expect(source, file).toContain("<GoogleDataNote");
      expect(source, file).not.toMatch(/Google&apos;s free tier, Google may use/); // no second wording to drift
    }
  });
});
