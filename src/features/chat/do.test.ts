import { describe, expect, it, vi } from "vitest";
import { createAccount } from "@/shared/auth/accounts";
import { openDb } from "@/shared/db/connection";
import { courses, journalEntries, keyDates, personalEvents, tasks } from "@/shared/db/schema";
import { eq } from "drizzle-orm";
import { runAction } from "./lib/do";
import { forModel, parseReply } from "./lib/prompt";
import { extractActions, parseAction } from "./lib/suggest";

vi.mock("server-only", () => ({}));

function setup() {
  const db = openDb(":memory:");
  const mk = (n: string) => {
    const r = createAccount(db, { username: n, email: `${n}@example.com`, passwordHash: "x" });
    if (!r.ok) throw new Error(r.message);
    return r.studentId;
  };
  const a = mk("ann");
  const b = mk("bob");
  const course = db
    .insert(courses)
    .values({
      studentId: a,
      name: "General Chemistry",
      code: "CHEM 201",
      term: "Fall 2026",
      termStartDate: "2026-09-01",
    })
    .returning()
    .get();
  return { db, a, b, course };
}

describe("suggested action markers", () => {
  it("parses good markers into buttons and hides them from the text", () => {
    const raw =
      "Plan it.\n[[do:task|CHEM 201|Review ch. 4-6|2026-12-10|90]]\n[[do:goal|CHEM 201|b+]]\nNext step: go.\n[[next]]\nWhat now?";
    const r = parseReply(raw);
    expect(r.actions).toEqual([
      { type: "task", course: "CHEM 201", title: "Review ch. 4-6", date: "2026-12-10", minutes: 90 },
      { type: "goal", course: "CHEM 201", letter: "B+" },
    ]);
    expect(r.text).not.toContain("[[do");
    expect(r.followUps).toEqual(["What now?"]);
    expect(forModel(raw)).not.toContain("[[do");
  });

  it("hides a half-written marker while streaming and rejects malformed ones", () => {
    expect(parseReply("Here.\n[[do:task|CHEM 201|Rev").text).toBe("Here.");
    expect(parseAction("task", "CHEM 201|Study|not-a-date|30")).toBeNull();
    expect(parseAction("goal", "CHEM 201|Z")).toBeNull();
    expect(parseAction("event", "none||2026-12-10")).toBeNull();
    expect(parseAction("delete", "x")).toBeNull();
    const many = Array.from({ length: 6 }, (_, i) => `[[do:journal|note ${i}]]`).join("\n");
    expect(extractActions(many)).toHaveLength(3);
    expect(parseAction("task", "CHEM 201|Study|2026-12-10|99999")).toMatchObject({ minutes: 480 });
  });
});

describe("running a confirmed action", () => {
  it("adds a to-do, a calendar date, a goal and a journal note for the signed-in student only", () => {
    const { db, a, b, course } = setup();
    expect(
      runAction(db, a, { type: "task", course: "chem201", title: "Review", date: "2026-12-10", minutes: 60 }).ok,
    ).toBe(true);
    expect(db.select().from(tasks).where(eq(tasks.courseId, course.id)).all()).toHaveLength(1);
    expect(runAction(db, a, { type: "event", course: "CHEM 201", title: "Final exam", date: "2026-12-15" }).ok).toBe(
      true,
    );
    expect(db.select().from(keyDates).all()[0]).toMatchObject({ type: "exam", date: "2026-12-15" });
    expect(runAction(db, a, { type: "event", course: "none", title: "Club meeting", date: "2026-12-11" }).ok).toBe(
      true,
    );
    expect(db.select().from(personalEvents).all()).toHaveLength(1);
    expect(runAction(db, a, { type: "goal", course: "CHEM 201", letter: "B+" }).ok).toBe(true);
    expect(db.select().from(courses).where(eq(courses.id, course.id)).get()?.targetGrade).toBe("B+");
    expect(runAction(db, a, { type: "journal", note: "Sick this week" }).ok).toBe(true);
    expect(db.select().from(journalEntries).all()[0]).toMatchObject({ studentId: a, note: "Sick this week" });

    // Another student can't touch Ann's course, and a letter off the scale is refused.
    expect(runAction(db, b, { type: "task", course: "CHEM 201", title: "x", date: "2026-12-10" }).ok).toBe(false);
    expect(runAction(db, b, { type: "goal", course: "CHEM 201", letter: "A" }).ok).toBe(false);
    expect(runAction(db, a, { type: "goal", course: "CHEM 201", letter: "E" }).ok).toBe(false);
    expect(runAction(db, a, { type: "drop-table", course: "x" }).ok).toBe(false);
  });
});
