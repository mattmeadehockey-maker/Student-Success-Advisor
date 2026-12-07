import Anthropic from "@anthropic-ai/sdk";
import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { students } from "@/shared/db/schema";
import { readCanvasConnection, saveCanvasConnection } from "@/shared/integrations/canvas-store";
import { readClaudeKey, saveClaudeKey } from "@/shared/integrations/claude-store";
import { checkClaudeKey } from "./key";
import { verifyClaudeKey, type KeyProbe } from "./verify";

const KEY = "sk-ant-api03-abcdefghijklmnopqrstuvwxyz";

describe("checkClaudeKey", () => {
  it("accepts a key and trims it", () => {
    expect(checkClaudeKey(`  "${KEY}"  `)).toEqual({ ok: true, key: KEY });
  });

  it("rejects the wrong shape", () => {
    for (const bad of [
      "",
      "   ",
      "hello",
      "sk-ant-",
      "sk-ant- has space inside-it-and-is-long",
      "x".repeat(40),
      `${KEY}${"a".repeat(300)}`,
    ]) {
      expect(checkClaudeKey(bad), bad.slice(0, 20)).toMatchObject({ ok: false });
    }
  });
});

describe("verifyClaudeKey", () => {
  const failing =
    (error: unknown): ((k: string) => KeyProbe) =>
    () => ({
      models: {
        list: () => Promise.reject(error),
      },
    });

  it("passes when Anthropic accepts the key", async () => {
    const seen: string[] = [];
    const ok = await verifyClaudeKey(KEY, (k) => {
      seen.push(k);
      return { models: { list: () => Promise.resolve([]) } };
    });
    expect(ok).toEqual({ ok: true });
    expect(seen).toEqual([KEY]);
  });

  it("explains a rejected key without echoing the key or the SDK's text", async () => {
    const err = new Anthropic.AuthenticationError(
      401,
      { error: { message: `invalid x-api-key ${KEY}` } },
      `invalid x-api-key ${KEY}`,
      new Headers(),
    );
    const r = await verifyClaudeKey(KEY, failing(err));
    expect(r).toMatchObject({ ok: false });
    expect(JSON.stringify(r)).not.toContain("sk-ant");
    expect(JSON.stringify(r)).toContain("rejected");
  });

  it("treats other failures as 'try again', not as a bad key", async () => {
    const r = await verifyClaudeKey(KEY, failing(new Error(`boom ${KEY}`)));
    expect(r).toMatchObject({ ok: false });
    expect(JSON.stringify(r)).not.toContain("sk-ant");
    expect(JSON.stringify(r)).toContain("Try again");
  });
});

describe("claude key store", () => {
  let db: Db;
  let a: string;
  let b: string;
  const key = randomBytes(32);

  beforeEach(() => {
    db = openDb(":memory:");
    a = db.insert(students).values({ name: "A" }).returning().get().id;
    b = db.insert(students).values({ name: "B" }).returning().get().id;
  });

  it("keeps each student's key separate and encrypted", () => {
    saveClaudeKey(db, a, key, KEY);
    expect(readClaudeKey(db, a, key)).toBe(KEY);
    expect(readClaudeKey(db, b, key)).toBeNull();
    expect(JSON.stringify(db.$client.prepare("select * from student_integrations").all())).not.toContain("abcdefghij");
  });

  it("replaces and removes a key", () => {
    saveClaudeKey(db, a, key, KEY);
    saveClaudeKey(db, a, key, `${KEY}-new`);
    expect(readClaudeKey(db, a, key)).toBe(`${KEY}-new`);
    saveClaudeKey(db, a, key, null);
    expect(readClaudeKey(db, a, key)).toBeNull();
  });

  it("is independent of the Canvas connection in the same row", () => {
    saveClaudeKey(db, a, key, KEY);
    // A Claude key alone must not count as having saved a Canvas connection (the owner's .env.local Canvas fallback relies on this).
    expect(readCanvasConnection(db, a, key)).toBeNull();

    saveCanvasConnection(db, a, key, { icsUrl: "https://a.instructure.com/feeds/calendars/user_a.ics" });
    expect(readClaudeKey(db, a, key)).toBe(KEY);
    expect(readCanvasConnection(db, a, key)).toMatchObject({
      icsUrl: "https://a.instructure.com/feeds/calendars/user_a.ics",
    });

    saveClaudeKey(db, a, key, null);
    expect(readCanvasConnection(db, a, key)).toMatchObject({
      icsUrl: "https://a.instructure.com/feeds/calendars/user_a.ics",
    });
  });

  it("an emptied Canvas connection still counts as saved (so .env.local stops applying)", () => {
    saveCanvasConnection(db, a, key, { baseUrl: null, token: null, icsUrl: null });
    expect(readCanvasConnection(db, a, key)).toEqual({ baseUrl: null, token: null, icsUrl: null, platform: null });
  });
});
