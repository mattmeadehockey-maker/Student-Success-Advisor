import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { eq } from "drizzle-orm";
import { createAccount } from "@/shared/auth/accounts";
import { openDb, type Db } from "@/shared/db/connection";
import {
  accounts,
  assignments,
  courses,
  emailSends,
  gradingCategories,
  sessions,
  siteSettings,
  studentSegments,
  students,
  usageEvents,
} from "@/shared/db/schema";
import { classifyStage, computeSegment, engagementScore, getSegment, refreshAllSegmentsDaily } from "./segments";
import { addTag, bulkTag, listTags, normalizeTag, removeTag, tagsByStudent } from "./tags";

const NOW = new Date("2026-12-10T15:00:00Z");
const D = 86_400_000;
const ago = (days: number) => new Date(NOW.getTime() - days * D);

describe("classifyStage", () => {
  const base = { now: NOW, signedUpAt: ago(100), setupDone: true, lastActiveAt: ago(1) };
  it("active, cooling, dormant, lapsed by days since last use", () => {
    expect(classifyStage({ ...base, lastActiveAt: ago(0) })).toBe("active");
    expect(classifyStage({ ...base, lastActiveAt: ago(7) })).toBe("active");
    expect(classifyStage({ ...base, lastActiveAt: ago(8) })).toBe("cooling");
    expect(classifyStage({ ...base, lastActiveAt: ago(21) })).toBe("cooling");
    expect(classifyStage({ ...base, lastActiveAt: ago(22) })).toBe("dormant");
    expect(classifyStage({ ...base, lastActiveAt: ago(60) })).toBe("dormant");
    expect(classifyStage({ ...base, lastActiveAt: ago(61) })).toBe("lapsed");
  });
  it("new and stalled setup depend on age when setup is not done", () => {
    expect(classifyStage({ ...base, setupDone: false, signedUpAt: ago(3), lastActiveAt: ago(1) })).toBe("new");
    expect(classifyStage({ ...base, setupDone: false, signedUpAt: ago(7), lastActiveAt: ago(1) })).toBe(
      "stalled_setup",
    );
  });
  it("lapsed wins even when setup was never done", () => {
    expect(classifyStage({ ...base, setupDone: false, signedUpAt: ago(200), lastActiveAt: ago(90) })).toBe("lapsed");
  });
  it("never-active accounts count from sign-up", () => {
    expect(classifyStage({ ...base, signedUpAt: ago(2), lastActiveAt: null })).toBe("active");
    expect(classifyStage({ ...base, signedUpAt: ago(80), lastActiveAt: null })).toBe("lapsed");
  });
});

describe("engagementScore", () => {
  it("is 0 for nothing and 100 for a lot, never outside", () => {
    expect(engagementScore({ activeDays30: 0, features30: 0, emailResponses30: 0 })).toBe(0);
    expect(engagementScore({ activeDays30: 99, features30: 99, emailResponses30: 99 })).toBe(100);
  });
  it("weights days most", () => {
    expect(engagementScore({ activeDays30: 6, features30: 0, emailResponses30: 0 })).toBe(25);
    expect(engagementScore({ activeDays30: 0, features30: 5, emailResponses30: 0 })).toBe(20);
    expect(engagementScore({ activeDays30: 0, features30: 0, emailResponses30: 1 })).toBe(10);
  });
});

describe("computeSegment", () => {
  let db: Db;
  let sid: string;
  beforeEach(() => {
    db = openDb(":memory:");
    const r = createAccount(db, { username: "ann", email: "ann@example.com", passwordHash: "x" });
    if (!r.ok) throw new Error(r.message);
    sid = r.studentId;
    db.update(accounts)
      .set({ emailVerifiedAt: ago(100) })
      .where(eq(accounts.studentId, sid))
      .run();
    db.update(students)
      .set({ createdAt: ago(100), onboardingDoneAt: ago(99) })
      .where(eq(students.id, sid))
      .run();
  });
  const accountId = () => db.select().from(accounts).where(eq(accounts.studentId, sid)).get()!.id;
  const session = (at: Date) =>
    db
      .insert(sessions)
      .values({ id: `s${at.getTime()}`, accountId: accountId(), lastUsedAt: at })
      .run();
  const course = (start: string) =>
    db
      .insert(courses)
      .values({
        studentId: sid,
        name: "Ops",
        code: "OIM 2000",
        term: "Fall",
        termStartDate: start,
        targetGrade: "A",
        goalSetAt: ago(50),
      })
      .returning()
      .get();

  it("a quiet account with no courses is lapsed or active by its last session, and not between terms", () => {
    session(ago(2));
    expect(computeSegment(db, sid, NOW)).toMatchObject({ stage: "active", betweenTerms: false, signals: [] });
  });

  it("counts usage days and features, and email responses, into engagement", () => {
    session(ago(1));
    for (const [day, feature] of [
      ["2026-12-09", "chat"],
      ["2026-12-08", "chat"],
      ["2026-12-07", "journal"],
    ])
      db.insert(usageEvents).values({ studentId: sid, feature, day }).run();
    db.insert(emailSends)
      .values({
        studentId: sid,
        kind: "weekly_recap",
        dedupeKey: "k",
        status: "sent",
        createdAt: ago(3),
        clickedAt: ago(3),
      })
      .run();
    // 3 days of 12 -> 12.5, 2 features of 5 -> 8, 1 response of 3 -> 10
    expect(computeSegment(db, sid, NOW).engagement).toBe(31);
  });

  it("a course in progress means not between terms; an old one with nothing due means between terms", () => {
    session(ago(1));
    course("2026-09-01");
    expect(computeSegment(db, sid, NOW).betweenTerms).toBe(false);
    db.delete(courses).run();
    course("2026-01-12");
    expect(computeSegment(db, sid, NOW).betweenTerms).toBe(true);
  });

  it("work due soon keeps an odd-dated term in progress", () => {
    session(ago(1));
    const c = course("2025-01-01");
    db.insert(assignments)
      .values({ courseId: c.id, title: "Paper", dueAt: new Date(NOW.getTime() + 5 * D), pointsPossible: 10 })
      .run();
    expect(computeSegment(db, sid, NOW).betweenTerms).toBe(false);
  });

  it("flags a heavy week", () => {
    session(ago(1));
    const c = course("2026-09-01");
    for (let i = 1; i <= 4; i++)
      db.insert(assignments)
        .values({ courseId: c.id, title: `HW ${i}`, dueAt: new Date(NOW.getTime() + i * D), pointsPossible: 10 })
        .run();
    expect(computeSegment(db, sid, NOW).signals).toContain("heavy_week");
  });

  it("flags below_target and on_track from graded work", () => {
    session(ago(1));
    const c = course("2026-09-01");
    const cat = db.insert(gradingCategories).values({ courseId: c.id, name: "All", weight: 100 }).returning().get();
    db.insert(assignments)
      .values({
        courseId: c.id,
        categoryId: cat.id,
        title: "Exam",
        pointsPossible: 100,
        score: 60,
        status: "graded",
        gradedAt: ago(5),
        dueAt: ago(6),
      })
      .run();
    expect(computeSegment(db, sid, NOW).signals).toEqual(["below_target"]);
    db.update(assignments).set({ score: 98 }).run();
    expect(computeSegment(db, sid, NOW).signals).toEqual(["on_track"]);
  });

  it("stores, reuses until stale, and recomputes", () => {
    session(ago(1));
    const first = getSegment(db, sid, NOW);
    expect(db.select().from(studentSegments).all()).toHaveLength(1);
    db.update(studentSegments).set({ stage: "dormant" }).run();
    expect(getSegment(db, sid, new Date(NOW.getTime() + 3_600_000)).stage).toBe("dormant"); // still fresh
    expect(getSegment(db, sid, new Date(NOW.getTime() + 30 * 3_600_000)).stage).toBe(first.stage); // stale: recomputed
  });

  it("refreshes everyone once a day, not twice", () => {
    session(ago(1));
    expect(refreshAllSegmentsDaily(db, NOW)).toBe(1);
    expect(refreshAllSegmentsDaily(db, new Date(NOW.getTime() + 3_600_000))).toBe(0);
    expect(refreshAllSegmentsDaily(db, new Date(NOW.getTime() + 25 * 3_600_000))).toBe(1);
    expect(
      db
        .select()
        .from(siteSettings)
        .all()
        .some((r) => r.key === "email_segments_day"),
    ).toBe(true);
  });
});

describe("tags", () => {
  let db: Db;
  let a: string;
  let b: string;
  beforeEach(() => {
    db = openDb(":memory:");
    const mk = (n: string) => {
      const r = createAccount(db, { username: n, email: `${n}@example.com`, passwordHash: "x" });
      if (!r.ok) throw new Error(r.message);
      return r.studentId;
    };
    a = mk("ann");
    b = mk("bob");
  });

  it("normalizes and validates", () => {
    expect(normalizeTag("  Do Not  ")).toBe("do_not");
    expect(addTag(db, a, "VIP")).toEqual({ ok: true, tag: "vip" });
    expect(addTag(db, a, "has space!").ok).toBe(false);
    expect(addTag(db, a, "").ok).toBe(false);
    expect(addTag(db, a, "x".repeat(25)).ok).toBe(false);
    expect(listTags(db, a)).toEqual(["vip"]);
  });
  it("adding twice is harmless; removing works; tags are per student", () => {
    addTag(db, a, "test");
    addTag(db, a, "test");
    addTag(db, b, "beta");
    expect(listTags(db, a)).toEqual(["test"]);
    removeTag(db, a, "TEST");
    expect(listTags(db, a)).toEqual([]);
    expect(listTags(db, b)).toEqual(["beta"]);
  });
  it("caps tags per student", () => {
    for (let i = 0; i < 10; i++) addTag(db, a, `t${i}`);
    expect(addTag(db, a, "one-more").ok).toBe(false);
  });
  it("bulk add and remove report how many changed", () => {
    expect(bulkTag(db, [a, b], "beta", true)).toBe(2);
    expect(bulkTag(db, [a, b], "beta", true)).toBe(0);
    expect(bulkTag(db, [a], "beta", false)).toBe(1);
    expect([...tagsByStudent(db).entries()]).toEqual([[b, ["beta"]]]);
  });
});
