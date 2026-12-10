import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { openDb } from "@/shared/db/connection";
import { students, syllabusDocs } from "@/shared/db/schema";
import { createGeminiClient } from "./client";
import { readJsonWithGemini } from "./read-json";
import { sweepStuckExtractions } from "./stuck";

const ok = { candidates: [{ finishReason: "STOP", content: { parts: [{ text: "{}" }] } }] };
const res = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });
const req = { model: "a", system: "s", userText: "u", schema: {}, maxOutputTokens: 10 };
const sleep = async () => {};

afterEach(() => vi.unstubAllGlobals());

describe("generateJson retries", () => {
  it("retries a 503 and then succeeds", async () => {
    const f = vi.fn().mockResolvedValueOnce(res(503)).mockResolvedValueOnce(res(200, ok));
    vi.stubGlobal("fetch", f);
    const r = await createGeminiClient("k", { sleep }).generateJson(req);
    expect(r.text).toBe("{}");
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("gives up after 3 attempts", async () => {
    const f = vi.fn().mockImplementation(async () => res(503));
    vi.stubGlobal("fetch", f);
    await expect(createGeminiClient("k", { sleep }).generateJson(req)).rejects.toMatchObject({ status: 503 });
    expect(f).toHaveBeenCalledTimes(3);
  });
  it("does not retry a 400 or 401", async () => {
    for (const status of [400, 401]) {
      const f = vi.fn().mockImplementation(async () => res(status));
      vi.stubGlobal("fetch", f);
      await expect(createGeminiClient("k", { sleep }).generateJson(req)).rejects.toMatchObject({ status });
      expect(f).toHaveBeenCalledTimes(1);
    }
  });
  it("tries the fallback model after repeated 5xx", async () => {
    const f = vi.fn().mockImplementation(async (url: string) => (url.includes("models/b:") ? res(200, ok) : res(500)));
    vi.stubGlobal("fetch", f);
    const r = await createGeminiClient("k", { sleep, fallbackModel: "b" }).generateJson(req);
    expect(r.text).toBe("{}");
    expect(f).toHaveBeenCalledTimes(4);
  });
});

describe("readJsonWithGemini", () => {
  const schema = z.object({ n: z.number() });
  const run = (texts: string[]) => {
    let i = 0;
    const client = {
      generateJson: async () => ({
        text: texts[Math.min(i++, texts.length - 1)],
        finishReason: "STOP",
        blocked: false,
      }),
    };
    return readJsonWithGemini({
      client,
      model: "m",
      system: "s",
      userText: "u",
      schema,
      maxOutputTokens: 1,
      what: "the syllabus",
      fail: (m) => new Error(m),
    }).then((v) => ({ v, calls: i }));
  };
  it("asks again once when the first answer is unusable", async () => {
    expect(await run(["nope", '{"n":1}'])).toEqual({ v: { n: 1 }, calls: 2 });
  });
  it("fails after a second bad answer", async () => {
    await expect(run(['{"n":"x"}'])).rejects.toThrow("expected shape");
  });
});

describe("sweepStuckExtractions", () => {
  it("fails only old extracting rows", () => {
    const db = openDb(":memory:");
    const sid = db.insert(students).values({ name: "A" }).returning().get().id;
    const now = new Date();
    const mk = (min: number) =>
      db
        .insert(syllabusDocs)
        .values({
          studentId: sid,
          filePath: "x",
          status: "extracting",
          uploadedAt: new Date(now.getTime() - min * 60_000),
        })
        .returning()
        .get().id;
    const old = mk(30);
    const fresh = mk(2);
    sweepStuckExtractions(db, now);
    const rows = db.select().from(syllabusDocs).all();
    expect(rows.find((r) => r.id === old)?.status).toBe("failed");
    expect(rows.find((r) => r.id === fresh)?.status).toBe("extracting");
  });
});
