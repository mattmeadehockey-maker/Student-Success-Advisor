import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createAccount } from "@/shared/auth/accounts";
import { connectionToken } from "@/shared/connections/store";
import { openDb } from "@/shared/db/connection";
import { siteSettings } from "@/shared/db/schema";
import { saveGeminiKey } from "@/shared/integrations/gemini-store";
import { siteKeyFrom, siteKeySource, stopUsingSiteKey, adoptAsSiteKey } from "./site-key";

const secret = randomBytes(32);
const accept = async () => ({ ok: true }) as const;

function setup() {
  const db = openDb(":memory:");
  const r = createAccount(db, { username: "matt", email: "m@example.com", passwordHash: "x" });
  if (!r.ok) throw new Error(r.message);
  return { db, me: r.studentId };
}

describe("the site's Gemini key", () => {
  it("is the admin's chosen key first, else the server setting, else none", async () => {
    const { db, me } = setup();
    expect(siteKeyFrom(db, secret, undefined)).toBeNull();
    expect(siteKeySource(db, undefined)).toBe("none");
    expect(siteKeyFrom(db, secret, "env-key")).toBe("env-key");
    expect(siteKeySource(db, "env-key")).toBe("env");
    saveGeminiKey(db, me, secret, "AIza-mine");
    expect((await adoptAsSiteKey(db, me, secret, accept)).ok).toBe(true);
    expect(siteKeyFrom(db, secret, "env-key")).toBe("AIza-mine");
    expect(siteKeySource(db, "env-key")).toBe("admin");
    stopUsingSiteKey(db);
    expect(siteKeyFrom(db, secret, "env-key")).toBe("env-key");
  });

  it("refuses without a saved key or when Google rejects it, and stores it encrypted", async () => {
    const { db, me } = setup();
    expect(await adoptAsSiteKey(db, me, secret, accept)).toMatchObject({ ok: false });
    saveGeminiKey(db, me, secret, "AIza-mine");
    const reject = async () => ({ ok: false, message: "Google rejected that key." }) as const;
    expect(await adoptAsSiteKey(db, me, secret, reject)).toEqual({ ok: false, message: "Google rejected that key." });
    expect(connectionToken(db, "gemini", secret)).toBeNull();
    let checked = "";
    await adoptAsSiteKey(db, me, secret, async (k) => {
      checked = k;
      return { ok: true };
    });
    expect(checked).toBe("AIza-mine");
    const stored = db
      .select()
      .from(siteSettings)
      .all()
      .find((r) => r.key === "conn:gemini");
    expect(stored?.value).toBeTruthy();
    expect(stored?.value).not.toContain("AIza-mine");
  });
});
