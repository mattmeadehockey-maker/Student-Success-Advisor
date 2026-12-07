import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { studentIntegrations, students } from "@/shared/db/schema";
import { decryptSecret, encryptSecret } from "@/shared/secrets/crypto";
import { readCanvasConnection, saveCanvasConnection } from "./canvas-store";

describe("encryptSecret", () => {
  const key = randomBytes(32);

  it("round-trips and never repeats", () => {
    const a = encryptSecret("https://x.instructure.com/feeds/calendars/user_secret.ics", key);
    const b = encryptSecret("https://x.instructure.com/feeds/calendars/user_secret.ics", key);
    expect(a).not.toBe(b);
    expect(a).not.toContain("user_secret");
    expect(decryptSecret(a, key)).toBe("https://x.instructure.com/feeds/calendars/user_secret.ics");
  });

  it("returns null for another key, a changed value or junk", () => {
    const blob = encryptSecret("token", key);
    expect(decryptSecret(blob, randomBytes(32))).toBeNull();
    const parts = blob.split(":");
    parts[3] = Buffer.from("tampered").toString("base64");
    expect(decryptSecret(parts.join(":"), key)).toBeNull();
    expect(decryptSecret("nonsense", key)).toBeNull();
    expect(decryptSecret("", key)).toBeNull();
  });
});

describe("canvas connection store", () => {
  let db: Db;
  let a: string;
  let b: string;
  const key = randomBytes(32);

  beforeEach(() => {
    db = openDb(":memory:");
    a = db.insert(students).values({ name: "A" }).returning().get().id;
    b = db.insert(students).values({ name: "B" }).returning().get().id;
  });

  it("is null until something is saved", () => {
    expect(readCanvasConnection(db, a, key)).toBeNull();
  });

  it("keeps each student's connection separate and stores secrets encrypted", () => {
    saveCanvasConnection(db, a, key, {
      baseUrl: "https://a.instructure.com",
      token: "token-for-a-1234",
      icsUrl: "https://a.instructure.com/feeds/calendars/user_a.ics",
    });
    saveCanvasConnection(db, b, key, { icsUrl: "https://b.instructure.com/feeds/calendars/user_b.ics" });

    expect(readCanvasConnection(db, a, key)).toEqual({
      baseUrl: "https://a.instructure.com",
      token: "token-for-a-1234",
      icsUrl: "https://a.instructure.com/feeds/calendars/user_a.ics",
      platform: null,
    });
    expect(readCanvasConnection(db, b, key)).toEqual({
      baseUrl: null,
      token: null,
      icsUrl: "https://b.instructure.com/feeds/calendars/user_b.ics",
      platform: null,
    });

    const raw = JSON.stringify(db.select().from(studentIntegrations).all());
    expect(raw).not.toContain("token-for-a-1234");
    expect(raw).not.toContain("user_a");
    expect(raw).not.toContain("user_b");
  });

  it("replaces what is given, keeps what is left out, and removes with null", () => {
    saveCanvasConnection(db, a, key, { baseUrl: "https://a.instructure.com", token: "token-for-a-1234" });
    saveCanvasConnection(db, a, key, { icsUrl: "https://a.instructure.com/feeds/calendars/user_a.ics" });
    expect(readCanvasConnection(db, a, key)).toMatchObject({ token: "token-for-a-1234" });

    saveCanvasConnection(db, a, key, { token: "newer-token-5678" });
    expect(readCanvasConnection(db, a, key)).toMatchObject({
      baseUrl: "https://a.instructure.com",
      token: "newer-token-5678",
    });

    saveCanvasConnection(db, a, key, { token: null });
    expect(readCanvasConnection(db, a, key)).toMatchObject({ token: null, baseUrl: "https://a.instructure.com" });
    expect(db.select().from(studentIntegrations).where(eq(studentIntegrations.studentId, a)).all()).toHaveLength(1);
  });

  it("treats a value it can't decrypt (a lost key) as not saved", () => {
    saveCanvasConnection(db, a, key, { token: "token-for-a-1234" });
    expect(readCanvasConnection(db, a, randomBytes(32))).toMatchObject({ token: null });
  });
});
