import { describe, expect, it, vi } from "vitest";
import { createAccount } from "@/shared/auth/accounts";
import { deleteAccountAndData } from "@/shared/auth/accounts";
import { openDb } from "@/shared/db/connection";
import { accounts } from "@/shared/db/schema";
import { eq } from "drizzle-orm";
import {
  addFeedback,
  addLeavingNote,
  inbox,
  listIdeas,
  pulseDue,
  pulseSummary,
  recordPulse,
  setDone,
  toggleVote,
} from "./feedback";

vi.mock("server-only", () => ({}));

const DAY = 86_400_000;

function setup() {
  const db = openDb(":memory:");
  const mk = (n: string) => {
    const r = createAccount(db, { username: n, email: `${n}@example.com`, passwordHash: "x" });
    if (!r.ok) throw new Error(r.message);
    return r;
  };
  return { db, a: mk("ann"), b: mk("bob") };
}

describe("feedback and ideas", () => {
  it("checks the text, lets students vote once each, and shows the admin no names", () => {
    const { db, a, b } = setup();
    expect(addFeedback(db, a.studentId, "idea", "  ").ok).toBe(false);
    expect(addFeedback(db, a.studentId, "idea", "x".repeat(1001)).ok).toBe(false);
    expect(addFeedback(db, a.studentId, "idea", "Dark mode for the calendar").ok).toBe(true);
    expect(addFeedback(db, b.studentId, "feedback", "Love the chat").ok).toBe(true);
    const idea = listIdeas(db, a.studentId)[0];
    expect(idea).toMatchObject({ message: "Dark mode for the calendar", votes: 0, mine: false });
    toggleVote(db, a.studentId, idea.id);
    toggleVote(db, b.studentId, idea.id);
    toggleVote(db, b.studentId, idea.id); // second tap removes it
    expect(listIdeas(db, b.studentId)[0]).toMatchObject({ votes: 1, mine: false });
    expect(toggleVote(db, a.studentId, "missing").ok).toBe(false);
    const items = inbox(db);
    expect(items.map((i) => i.kind).sort()).toEqual(["feedback", "idea"]);
    expect(JSON.stringify(items)).not.toContain(a.studentId);
    setDone(db, idea.id, true);
    expect(inbox(db).find((i) => i.id === idea.id)?.done).toBe(true);
  });

  it("limits how much one student can send in a day", () => {
    const { db, a } = setup();
    for (let i = 0; i < 10; i++) expect(addFeedback(db, a.studentId, "feedback", `note number ${i}`).ok).toBe(true);
    expect(addFeedback(db, a.studentId, "feedback", "one more").ok).toBe(false);
  });

  it("keeps a leaving note with no link to the student, and removes a deleted student's own items", () => {
    const { db, a } = setup();
    addFeedback(db, a.studentId, "feedback", "my private thoughts");
    addLeavingNote(db, "Too much setup");
    deleteAccountAndData(db, a.accountId);
    expect(inbox(db).map((i) => i.message)).toEqual(["Too much setup"]);
  });
});

describe("pulse", () => {
  it("is asked of week-old accounts, then not again for 45 days, and skipping counts", () => {
    const { db, a } = setup();
    const now = new Date("2026-12-20T12:00:00Z");
    db.update(accounts).set({ createdAt: now }).where(eq(accounts.id, a.accountId)).run();
    expect(pulseDue(db, a.studentId, now)).toBe(false);
    db.update(accounts)
      .set({ createdAt: new Date(now.getTime() - 10 * DAY) })
      .where(eq(accounts.id, a.accountId))
      .run();
    expect(pulseDue(db, a.studentId, now)).toBe(true);
    expect(recordPulse(db, a.studentId, 9, now).ok).toBe(false);
    expect(recordPulse(db, a.studentId, 4, now).ok).toBe(true);
    expect(pulseDue(db, a.studentId, new Date(now.getTime() + 10 * DAY))).toBe(false);
    expect(pulseDue(db, a.studentId, new Date(now.getTime() + 50 * DAY))).toBe(true);
    recordPulse(db, a.studentId, null, new Date(now.getTime() + 50 * DAY));
    expect(pulseSummary(db, 90, new Date(now.getTime() + 51 * DAY))).toMatchObject({ total: 1, average: 4 });
  });
});
