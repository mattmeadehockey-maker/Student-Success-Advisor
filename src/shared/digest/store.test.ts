import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { eq } from "drizzle-orm";
import { createAccount } from "@/shared/auth/accounts";
import { openDb, type Db } from "@/shared/db/connection";
import { accounts, assignments, courses, digestSettings, students } from "@/shared/db/schema";
import { emailConfig } from "@/shared/email/config";
import type { EmailMessage } from "@/shared/email/send";
import { isDigestOn, sendDueDigests, setDigest, unsubscribeByToken, unsubscribeStudent } from "./store";

const NOW = new Date("2026-12-13T23:30:00Z"); // Sunday 6:30 pm in New York
const cfg = emailConfig({ APP_URL: "https://example.test" });

let db: Db;
let sent: EmailMessage[];
const send = async (m: EmailMessage) => {
  sent.push(m);
  return { ok: true } as const;
};

function student(name: string, o: { confirmed?: boolean } = {}) {
  const r = createAccount(db, { username: name, email: `${name}@example.com`, passwordHash: "x" });
  if (!r.ok) throw new Error(r.message);
  if (o.confirmed !== false)
    db.update(accounts).set({ emailVerifiedAt: NOW }).where(eq(accounts.studentId, r.studentId)).run();
  const c = db
    .insert(courses)
    .values({ studentId: r.studentId, name: "Ops", code: "OIM 2000", term: "Fall", termStartDate: "2026-09-01" })
    .returning()
    .get();
  db.insert(assignments)
    .values({
      courseId: c.id,
      title: "Problem set",
      dueAt: new Date(NOW.getTime() + 2 * 86_400_000),
      pointsPossible: 10,
    })
    .run();
  return r.studentId;
}

beforeEach(() => {
  db = openDb(":memory:");
  sent = [];
  student("boss"); // the first account is the admin
});

describe("weekly digest", () => {
  it("is off until turned on, and toggles", () => {
    const id = student("kid");
    expect(isDigestOn(db, id)).toBe(false);
    setDigest(db, id, true);
    expect(isDigestOn(db, id)).toBe(true);
    setDigest(db, id, false);
    expect(isDigestOn(db, id)).toBe(false);
  });

  it("sends once to an opted-in student, with the due work and an unsubscribe link, and not again the same week", async () => {
    const id = student("kid");
    setDigest(db, id, true);
    expect(await sendDueDigests(db, send, cfg, NOW)).toMatchObject({ sent: 1, failed: 0 });
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("kid@example.com");
    expect(sent[0].text).toContain("OIM 2000: Problem set");
    expect(sent[0].text).toMatch(/https:\/\/example\.test\/unsubscribe\?t=[0-9a-f]{48}/);
    await sendDueDigests(db, send, cfg, new Date(NOW.getTime() + 30 * 60_000));
    expect(sent).toHaveLength(1);
    // A week later, with new work due, it goes out again.
    const nextWeek = new Date(NOW.getTime() + 7 * 86_400_000);
    const course = db.select().from(courses).where(eq(courses.studentId, id)).get()!;
    db.insert(assignments)
      .values({
        courseId: course.id,
        title: "Essay",
        dueAt: new Date(nextWeek.getTime() + 86_400_000),
        pointsPossible: 20,
      })
      .run();
    await sendDueDigests(db, send, cfg, nextWeek);
    expect(sent).toHaveLength(2);
    expect(sent[1].text).toContain("Essay");
  });

  it("never sends to someone who hasn't opted in, an unconfirmed email, or off-hours", async () => {
    student("never");
    const unconfirmed = student("new", { confirmed: false });
    setDigest(db, unconfirmed, true);
    expect((await sendDueDigests(db, send, cfg, NOW)).sent).toBe(0);
    const off = student("late");
    setDigest(db, off, true);
    await sendDueDigests(db, send, cfg, new Date("2026-12-14T23:30:00Z")); // Monday
    expect(sent).toHaveLength(0);
  });

  it("gives the week back when the send fails", async () => {
    const id = student("kid");
    setDigest(db, id, true);
    const r = await sendDueDigests(db, async () => ({ ok: false, message: "x" }), cfg, NOW);
    expect(r.failed).toBe(1);
    expect(db.select().from(digestSettings).where(eq(digestSettings.studentId, id)).get()?.lastSentAt).toBeNull();
  });

  it("unsubscribes by token, and only with a real one", () => {
    const id = student("kid");
    setDigest(db, id, true);
    const token = db.select().from(digestSettings).where(eq(digestSettings.studentId, id)).get()!.token;
    expect(unsubscribeByToken(db, "nope")).toBe(false);
    expect(unsubscribeByToken(db, "0".repeat(48))).toBe(false);
    expect(isDigestOn(db, id)).toBe(true);
    expect(unsubscribeByToken(db, token)).toBe(true);
    expect(isDigestOn(db, id)).toBe(false);
  });

  it("is removed with the student", () => {
    const id = student("kid");
    setDigest(db, id, true);
    db.delete(students).where(eq(students.id, id)).run();
    expect(db.select().from(digestSettings).all()).toHaveLength(0);
  });
});

describe("unsubscribeStudent", () => {
  it("says whose digest was turned off, and nothing for a bad token", () => {
    const db = openDb(":memory:");
    const id = db.insert(students).values({ name: "Z" }).returning({ id: students.id }).get().id;
    setDigest(db, id, true);
    const token = db.select().from(digestSettings).get()!.token;
    expect(unsubscribeStudent(db, "nope")).toBeNull();
    expect(unsubscribeStudent(db, "0".repeat(48))).toBeNull();
    expect(unsubscribeStudent(db, token)).toBe(id);
    expect(isDigestOn(db, id)).toBe(false);
  });
});
