import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** Every admin server action must check admin rights itself (directly, or through `target()` which does). */
const ACTION_FILES = [
  "src/shared/auth/admin-actions.ts",
  "src/features/email/admin-actions.ts",
  "src/features/email/campaign-actions.ts",
];

describe("admin actions", () => {
  for (const file of ACTION_FILES) {
    it(`${file}: each exported action checks admin rights first`, () => {
      const source = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
      const actions = source.split(/\n(?=export (?:async )?function )/).slice(1);
      expect(actions.length).toBeGreaterThan(0);
      for (const body of actions) {
        const name = /function (\w+)/.exec(body)?.[1];
        expect(/requireOwner|await (?:student)?[tT]arget\(/.test(body), `${name} must check admin rights`).toBe(true);
      }
    });
  }

  it("the owner layout gates every /owner page", () => {
    const layout = readFileSync("src/app/(app)/owner/layout.tsx", "utf8");
    expect(layout).toContain("await requireOwner()");
  });
});
