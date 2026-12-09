import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { PROCESSORS, RATING_NOTICE } from "./processors";

describe("who handles student data", () => {
  it("names Fly.io, Resend, Google Gemini and the off-site storage, each with what it receives", () => {
    expect(PROCESSORS.map((p) => p.name)).toEqual(["Fly.io", "Resend", "Google Gemini", "Off-site backup storage"]);
    for (const p of PROCESSORS) {
      expect(p.role.length).toBeGreaterThan(4);
      expect(p.receives.length).toBeGreaterThan(20);
    }
  });

  it("is what the privacy notice and the Privacy settings card both show", () => {
    const notice = fs.readFileSync("src/app/privacy/page.tsx", "utf8");
    expect(notice).toContain("PROCESSORS.map");
    expect(notice).toContain("RATING_NOTICE");
    expect(fs.readFileSync("src/shared/settings/account-sections.tsx", "utf8")).toContain("PROCESSORS.map");
    expect(RATING_NOTICE).toMatch(/question and the answer are kept with the rating/);
  });
});
