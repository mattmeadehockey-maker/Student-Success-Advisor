import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { openDb, type Db } from "@/shared/db/connection";
import { assignments, calendarFeeds, courses, keyDates, personalEvents, students } from "@/shared/db/schema";
import { createFeed, feedEvents, feedForToken, hasLiveFeed, revokeFeed, studentForToken } from "./feed";

const NOW = new Date("2026-12-09T12:00:00Z");
const DAY = 86_400_000;

let db: Db;
function student(code: string) {
  const s = db
    .insert(students)
    .values({ name: `S ${code}` })
    .returning()
    .get();
  const c = db
    .insert(courses)
    .values({ studentId: s.id, name: code, code, term: "Fall", termStartDate: "2026-09-01" })
    .returning()
    .get();
  db.insert(assignments)
    .values({ courseId: c.id, title: `${code} homework`, dueAt: new Date(NOW.getTime() + DAY), pointsPossible: 10 })
    .run();
  db.insert(assignments)
    .values({ courseId: c.id, title: `${code} old`, dueAt: new Date(NOW.getTime() - 30 * DAY) })
    .run();
  db.insert(assignments)
    .values({ courseId: c.id, title: `${code} excused`, dueAt: new Date(NOW.getTime() + DAY), status: "excused" })
    .run();
  db.insert(assignments)
    .values({ courseId: c.id, title: `${code} undated` })
    .run();
  db.insert(keyDates)
    .values({ courseId: c.id, title: `${code} midterm`, date: "2026-12-15", type: "exam" })
    .run();
  db.insert(personalEvents)
    .values({ studentId: s.id, title: `${code} trip`, date: "2026-12-20" })
    .run();
  return s.id;
}

beforeEach(() => {
  db = openDb(":memory:");
});

describe("calendar feed", () => {
  it("includes upcoming and recent due dates, key dates and personal events, and skips excused, undated and old work", () => {
    const a = student("OIM 2000");
    const summaries = feedEvents(db, a, NOW)
      .map((e) => e.summary)
      .sort();
    expect(summaries).toEqual(["OIM 2000 trip", "OIM 2000: OIM 2000 homework", "OIM 2000: OIM 2000 midterm"].sort());
  });

  it("stores only a hash, and the token opens the feed until revoked", () => {
    const a = student("OIM 2000");
    const token = createFeed(db, a, NOW);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(
      db
        .select()
        .from(calendarFeeds)
        .all()
        .some((r) => r.tokenHash.includes(token)),
    ).toBe(false);
    expect(hasLiveFeed(db, a)).toBe(true);
    expect(feedForToken(db, token, NOW)).toContain("BEGIN:VCALENDAR");
    revokeFeed(db, a, NOW);
    expect(hasLiveFeed(db, a)).toBe(false);
    expect(feedForToken(db, token, NOW)).toBeNull();
  });

  it("a new link ends the old one", () => {
    const a = student("OIM 2000");
    const first = createFeed(db, a, NOW);
    const second = createFeed(db, a, NOW);
    expect(studentForToken(db, first)).toBeNull();
    expect(studentForToken(db, second)?.studentId).toBe(a);
    expect(db.select().from(calendarFeeds).where(eq(calendarFeeds.studentId, a)).all()).toHaveLength(2);
  });

  it("rejects malformed and unknown tokens", () => {
    student("OIM 2000");
    for (const t of ["", "short", "x".repeat(43), "../../etc/passwd", "a".repeat(44)])
      expect(studentForToken(db, t)).toBeNull();
  });

  it("two students' feeds hold only their own events, and revoking one leaves the other", () => {
    const a = student("OIM 2000");
    const b = student("ACC 1000");
    const ta = createFeed(db, a, NOW);
    const tb = createFeed(db, b, NOW);
    const fa = feedForToken(db, ta, NOW)!;
    const fb = feedForToken(db, tb, NOW)!;
    expect(fa).toContain("OIM 2000");
    expect(fa).not.toContain("ACC 1000");
    expect(fb).toContain("ACC 1000");
    expect(fb).not.toContain("OIM 2000");
    revokeFeed(db, a, NOW);
    expect(feedForToken(db, tb, NOW)).not.toBeNull();
  });

  it("is removed with the student", () => {
    const a = student("OIM 2000");
    createFeed(db, a, NOW);
    db.delete(students).where(eq(students.id, a)).run();
    expect(db.select().from(calendarFeeds).all()).toHaveLength(0);
  });
});
