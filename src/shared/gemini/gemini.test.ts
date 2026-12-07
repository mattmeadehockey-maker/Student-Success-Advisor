import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { openDb } from "@/shared/db/connection";
import { students } from "@/shared/db/schema";
import { readClaudeKey, saveClaudeKey } from "@/shared/integrations/claude-store";
import { readGeminiKey, saveGeminiKey } from "@/shared/integrations/gemini-store";
import { GeminiApiError, describeGeminiError, toGeminiSchema } from "./client";
import { checkGeminiKey } from "./key";
import { verifyGeminiKey } from "./verify";
import { z } from "zod";

const KEY = "AIzaSyA-1234567890abcdefghijklmnopqrstu";

describe("checkGeminiKey", () => {
  it("accepts a pasted key, trimming quotes and spaces around it", () => {
    expect(checkGeminiKey(`  "${KEY}" `)).toEqual({ ok: true, key: KEY });
  });
  it("rejects empty, spaced and wrong-shaped keys", () => {
    expect(checkGeminiKey("").ok).toBe(false);
    expect(checkGeminiKey("AIza abc").ok).toBe(false);
    expect(checkGeminiKey("sk-ant-api03-xxxxxxxxxxxxxxxxxxxxxxxx").ok).toBe(false);
  });
});

describe("verifyGeminiKey", () => {
  it("passes when the probe succeeds", async () => {
    expect(await verifyGeminiKey(KEY, async () => {})).toEqual({ ok: true });
  });
  it("maps failures to messages that never contain the key", async () => {
    for (const [err, text] of [
      [new GeminiApiError(`bad ${KEY}`, 400), "rejected"],
      [new GeminiApiError("x", 0), "Couldn't reach"],
      [new Error(`boom ${KEY}`), "couldn't check"],
    ] as const) {
      const r = await verifyGeminiKey(KEY, async () => {
        throw err;
      });
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.message).toContain(text);
        expect(r.message).not.toContain(KEY);
      }
    }
  });
});

describe("describeGeminiError", () => {
  it("names the document and the quota", () => {
    expect(describeGeminiError(new GeminiApiError("x", 429))).toContain("free-tier limit");
    expect(describeGeminiError(new GeminiApiError("x", -1), "the transcript")).toContain("the transcript timed out");
  });
});

describe("toGeminiSchema", () => {
  it("drops $schema and keeps nullable fields", () => {
    const json = toGeminiSchema(z.object({ a: z.string().nullable() })) as Record<string, unknown>;
    expect(json).not.toHaveProperty("$schema");
    expect(JSON.stringify(json)).toContain("null");
  });
});

describe("gemini key store", () => {
  it("keeps each student's key separate and encrypted, and leaves the Claude key alone", () => {
    const db = openDb(":memory:");
    const a = db.insert(students).values({ name: "A" }).returning().get().id;
    const b = db.insert(students).values({ name: "B" }).returning().get().id;
    const key = randomBytes(32);
    saveClaudeKey(db, a, key, "sk-ant-claude-key-aaaaaaaaaaaa");
    saveGeminiKey(db, a, key, KEY);
    expect(readGeminiKey(db, a, key)).toBe(KEY);
    expect(readGeminiKey(db, b, key)).toBeNull();
    expect(readClaudeKey(db, a, key)).toBe("sk-ant-claude-key-aaaaaaaaaaaa");
    expect(JSON.stringify(db.$client.prepare("select * from student_integrations").all())).not.toContain("1234567890");
    saveGeminiKey(db, a, key, null);
    expect(readGeminiKey(db, a, key)).toBeNull();
    expect(readClaudeKey(db, a, key)).toBe("sk-ant-claude-key-aaaaaaaaaaaa");
  });
});
