import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { eq } from "drizzle-orm";
import { createAccount } from "@/shared/auth/accounts";
import { openDb, type Db } from "@/shared/db/connection";
import {
  accounts,
  assignments,
  gradingCategories,
  siteSettings,
  courses,
  digestSettings,
  emailPreferences,
  emailSends,
  semesters,
  sessions,
  studentSegments,
  students,
  syllabusDocs,
  syncState,
} from "@/shared/db/schema";
import { emailConfig } from "@/shared/email/config";
import type { EmailMessage } from "@/shared/email/send";
import { runEmailEngine } from "../run";
import { setEngineMode } from "../settings";
import { ALL_DETECTORS } from "./index";
import { termStartingNow } from "./checkins";

const D = 86_400_000;
const H = 3_600_000;
const WED = new Date("2026-12-09T20:00:00Z"); // Wednesday 3 pm in New York
const SUN = new Date("2026-12-13T23:30:00Z"); // Sunday 6:30 pm in New York
/** Links in the email go through /e/<id>?to=%2Fpath, so undo the percent-escapes before looking for a path. */
const unescapeLinks = (h: string) => h.replace(/%2F/gi, "/");
const cfg = emailConfig({ APP_URL: "https://example.test" });

let db: Db;
let sent: EmailMessage[];
const send = async (m: EmailMessage) => {
  sent.push(m);
  return { ok: true } as const;
};

function person(o: { joinedDaysAgo?: number; activeDaysAgo?: number | null; setupDone?: boolean; now?: Date } = {}) {
  const now = o.now ?? WED;
  const r = createAccount(db, { username: "ann", email: "ann@example.com", passwordHash: "x" });
  if (!r.ok) throw new Error(r.message);
  const joined = new Date(now.getTime() - (o.joinedDaysAgo ?? 100) * D);
  db.update(accounts).set({ emailVerifiedAt: joined }).where(eq(accounts.studentId, r.studentId)).run();
  db.update(students)
    .set({ createdAt: joined, onboardingDoneAt: o.setupDone === false ? null : joined })
    .where(eq(students.id, r.studentId))
    .run();
  const acc = db.select().from(accounts).where(eq(accounts.studentId, r.studentId)).get()!;
  if (o.activeDaysAgo !== null)
    db.insert(sessions)
      .values({ id: "s1", accountId: acc.id, lastUsedAt: new Date(now.getTime() - (o.activeDaysAgo ?? 5) * D) })
      .run();
  return r.studentId;
}

const course = (sid: string, over: Partial<typeof courses.$inferInsert> = {}) =>
  db
    .insert(courses)
    .values({ studentId: sid, name: "Chemistry", code: "CHEM 201", term: "Fall", termStartDate: "2026-09-01", ...over })
    .returning()
    .get();

const tick = (now: Date) => runEmailEngine({ db, send, cfg, now, detectors: ALL_DETECTORS });

beforeEach(() => {
  db = openDb(":memory:");
  sent = [];
  setEngineMode(db, "live");
});

describe("weekly recap", () => {
  it("goes out Sunday evening with what's due, and records where it left off", async () => {
    const sid = person();
    const c = course(sid);
    db.insert(assignments)
      .values({ courseId: c.id, title: "Lab report", dueAt: new Date(SUN.getTime() + 2 * D), pointsPossible: 10 })
      .run();
    await tick(SUN);
    expect(sent).toHaveLength(1);
    expect(sent[0].subject).toBe("Your week: 1 due");
    expect(unescapeLinks(sent[0].html)).toContain("Lab report");
    expect(sent[0].text).toContain("CHEM 201");
    const state = db.select().from(digestSettings).where(eq(digestSettings.studentId, sid)).get()!;
    expect(state.lastSentAt?.getTime()).toBe(SUN.getTime());
    expect(Object.keys(state.snapshot ?? {})).toEqual([c.id]);
  });

  it("stays quiet on other days, when there is nothing to say, and when the student turned it off", async () => {
    const sid = person();
    const c = course(sid);
    db.insert(assignments)
      .values({ courseId: c.id, title: "Lab", dueAt: new Date(WED.getTime() + 2 * D), pointsPossible: 10 })
      .run();
    await tick(WED);
    expect(sent).toHaveLength(0);
    db.delete(assignments).run();
    await tick(SUN);
    expect(sent).toHaveLength(0);
    db.insert(assignments)
      .values({ courseId: c.id, title: "Lab", dueAt: new Date(SUN.getTime() + 2 * D), pointsPossible: 10 })
      .run();
    db.update(emailPreferences)
      .set({ kindsOff: ["weekly_recap"] })
      .where(eq(emailPreferences.studentId, sid))
      .run();
    await tick(new Date(SUN.getTime() + 60_000));
    expect(sent).toHaveLength(0);
  });

  it("sends once a week even if two ticks fall in the window", async () => {
    const sid = person();
    const c = course(sid);
    db.insert(assignments)
      .values({ courseId: c.id, title: "Lab", dueAt: new Date(SUN.getTime() + 2 * D), pointsPossible: 10 })
      .run();
    expect(sid).toBeTruthy();
    await tick(SUN);
    await tick(new Date(SUN.getTime() + 15 * 60_000));
    expect(sent).toHaveLength(1);
  });
});

describe("welcome and setup nudges", () => {
  it("welcomes a new account once, not an old one", async () => {
    person({ joinedDaysAgo: 1, activeDaysAgo: 0 });
    await tick(WED);
    await tick(new Date(WED.getTime() + 15 * 60_000));
    expect(sent.map((m) => m.subject)).toEqual(["Welcome to Student Success Advisor"]);
    db = openDb(":memory:");
    setEngineMode(db, "live");
    sent = [];
    person({ joinedDaysAgo: 30, activeDaysAgo: 0 });
    await tick(WED);
    expect(sent).toHaveLength(0);
  });

  it("nudges about the next setup step after two days, and stops once setup is done", async () => {
    person({ joinedDaysAgo: 4, setupDone: false, activeDaysAgo: 2 });
    await tick(WED);
    expect(sent.map((m) => m.subject)).toContain("One step left: about you");
    sent = [];
    db.update(students).set({ onboardingDoneAt: WED, onboardingStep: 6 }).run();
    await tick(new Date(WED.getTime() + 3 * D));
    expect(sent.filter((m) => m.subject.startsWith("One step"))).toHaveLength(0);
  });

  it("a partly done setup names the step they got to", async () => {
    const sid = person({ joinedDaysAgo: 4, setupDone: true, activeDaysAgo: 2 });
    db.update(students).set({ onboardingStep: 3 }).where(eq(students.id, sid)).run();
    await tick(WED);
    expect(sent.map((m) => m.subject)).toContain("One step left: courses");
  });

  it("does not nudge accounts older than a month or ones who hid the setup bar", async () => {
    const sid = person({ joinedDaysAgo: 40, setupDone: false, activeDaysAgo: 2 });
    await tick(WED);
    expect(sent).toHaveLength(0);
    db.update(students)
      .set({ createdAt: new Date(WED.getTime() - 3 * D), setupHidden: true })
      .where(eq(students.id, sid))
      .run();
    await tick(new Date(WED.getTime() + 60_000));
    expect(sent).toHaveLength(0);
  });
});

describe("service emails", () => {
  it("tells a student when Canvas has been failing for over a day", async () => {
    const sid = person();
    db.insert(syncState)
      .values({ studentId: sid, source: "canvas", lastSyncedAt: new Date(WED.getTime() - 3 * D), lastError: "401" })
      .run();
    await tick(WED);
    expect(sent.map((m) => m.subject)).toEqual(["Your grades stopped updating"]);
    expect(unescapeLinks(sent[0].html)).toContain("/settings/canvas");
  });

  it("not on a fresh failure, a never-worked connection, or a healthy one", async () => {
    const sid = person();
    db.insert(syncState)
      .values({ studentId: sid, source: "canvas", lastSyncedAt: new Date(WED.getTime() - 2 * H), lastError: "x" })
      .run();
    await tick(WED);
    db.update(syncState).set({ lastSyncedAt: null }).run();
    await tick(new Date(WED.getTime() + 60_000));
    db.update(syncState)
      .set({ lastSyncedAt: new Date(WED.getTime() - 3 * D), lastError: null })
      .run();
    await tick(new Date(WED.getTime() + 120_000));
    expect(sent).toHaveLength(0);
  });

  it("reminds about a syllabus left for review, twice at most", async () => {
    const sid = person();
    const doc = db
      .insert(syllabusDocs)
      .values({
        studentId: sid,
        originalName: "chem.pdf",
        status: "ready",
        filePath: "x",
        uploadedAt: new Date(WED.getTime() - 2 * D),
      } as never)
      .returning()
      .get();
    await tick(WED);
    expect(sent.map((m) => m.subject)).toEqual(["Your syllabus is read. Confirm the weights"]);
    expect(unescapeLinks(sent[0].html)).toContain(`/syllabus/${doc.id}`);
    sent = [];
    await tick(new Date(WED.getTime() + 60_000)); // same tier: no repeat
    expect(sent).toHaveLength(0);
    await tick(new Date(WED.getTime() + 3 * D)); // 5 days old: second reminder
    expect(sent).toHaveLength(1);
    sent = [];
    await tick(new Date(WED.getTime() + 8 * D));
    expect(sent).toHaveLength(0);
  });

  it("leaves a syllabus alone in its first day", async () => {
    const sid = person();
    db.insert(syllabusDocs)
      .values({
        studentId: sid,
        originalName: "chem.pdf",
        status: "ready",
        filePath: "x",
        uploadedAt: new Date(WED.getTime() - 3 * H),
      } as never)
      .run();
    await tick(WED);
    expect(sent).toHaveLength(0);
  });
});

describe("academic emails", () => {
  it("warns about an exam in the next 48 hours when they haven't visited in days", async () => {
    const sid = person({ activeDaysAgo: 5 });
    const c = course(sid);
    db.insert(assignments)
      .values({ courseId: c.id, title: "Midterm exam", dueAt: new Date(WED.getTime() + 30 * H), pointsPossible: 100 })
      .run();
    await tick(WED);
    expect(sent).toHaveLength(1);
    expect(sent[0].subject).toMatch(/^CHEM 201 exam (Thu|Fri)/);
    expect(unescapeLinks(sent[0].html)).toContain(`/courses/${c.id}`);
  });

  it("not when they were here yesterday, or the exam is a week out, or it's a small assignment", async () => {
    const sid = person({ activeDaysAgo: 1 });
    const c = course(sid);
    db.insert(assignments)
      .values({ courseId: c.id, title: "Midterm exam", dueAt: new Date(WED.getTime() + 30 * H), pointsPossible: 100 })
      .run();
    await tick(WED);
    expect(sent.filter((m) => m.subject.includes("exam"))).toHaveLength(0);
    db.update(sessions)
      .set({ lastUsedAt: new Date(WED.getTime() - 5 * D) })
      .run();
    db.update(assignments)
      .set({ dueAt: new Date(WED.getTime() + 6 * D) })
      .run();
    await tick(new Date(WED.getTime() + 60_000));
    expect(sent.filter((m) => m.subject.includes("exam"))).toHaveLength(0);
    db.update(assignments)
      .set({ title: "Reading quiz", dueAt: new Date(WED.getTime() + 20 * H) })
      .run();
    await tick(new Date(WED.getTime() + 120_000));
    expect(sent.filter((m) => m.subject.includes("Reading"))).toHaveLength(0);
  });

  it("says when a course changes letter, using the last two daily refreshes", async () => {
    const sid = person({ activeDaysAgo: 0 });
    const c = course(sid);
    db.insert(siteSettings)
      .values({ key: "email_segments_day", value: WED.toISOString().slice(0, 10) })
      .run();
    db.insert(studentSegments)
      .values({
        studentId: sid,
        stage: "active",
        signals: [],
        betweenTerms: false,
        engagement: 10,
        letters: { [c.id]: { letter: "B+", percent: 88.4 } },
        prevLetters: { [c.id]: { letter: "B", percent: 86.2 } },
        computedAt: WED,
      })
      .run();
    await tick(WED);
    expect(sent.map((m) => m.subject)).toEqual(["CHEM 201 moved up to a B+"]);
    sent = [];
    await tick(new Date(WED.getTime() + 15 * 60_000));
    expect(sent).toHaveLength(0);
  });

  it("no grade email the first time, when there's nothing to compare with", async () => {
    const sid = person({ activeDaysAgo: 0 });
    const c = course(sid);
    db.insert(studentSegments)
      .values({
        studentId: sid,
        stage: "active",
        signals: [],
        betweenTerms: false,
        engagement: 0,
        letters: { [c.id]: { letter: "B", percent: 85 } },
        prevLetters: null,
        computedAt: WED,
      })
      .run();
    await tick(WED);
    expect(sent).toHaveLength(0);
  });
});

describe("check-ins", () => {
  it("welcomes someone back after two weeks, with what's new", async () => {
    const sid = person({ activeDaysAgo: 16 });
    const c = course(sid);
    db.insert(assignments)
      .values({ courseId: c.id, title: "Lab", dueAt: new Date(WED.getTime() + 2 * D), pointsPossible: 10 })
      .run();
    await tick(WED);
    expect(sent.map((m) => m.subject)).toEqual(["1 thing due this week"]);
  });

  it("says nothing after two weeks away if there is nothing new", async () => {
    person({ activeDaysAgo: 16 });
    await tick(WED);
    expect(sent).toHaveLength(0);
  });

  it("not before two weeks, and not after two months", async () => {
    const sid = person({ activeDaysAgo: 10 });
    const c = course(sid);
    db.insert(assignments)
      .values({ courseId: c.id, title: "Lab", dueAt: new Date(WED.getTime() + 2 * D), pointsPossible: 10 })
      .run();
    await tick(WED);
    expect(sent).toHaveLength(0);
    db.update(sessions)
      .set({ lastUsedAt: new Date(WED.getTime() - 70 * D) })
      .run();
    await tick(new Date(WED.getTime() + 60_000));
    expect(sent).toHaveLength(0);
  });

  it("knows which dates start a term", () => {
    expect(termStartingNow("2027-01-12")).toBe("Spring 2027");
    expect(termStartingNow("2027-02-05")).toBe("Spring 2027");
    expect(termStartingNow("2027-02-06")).toBeNull();
    expect(termStartingNow("2026-08-20")).toBe("Fall 2026");
    expect(termStartingNow("2026-09-16")).toBeNull();
    expect(termStartingNow("2026-12-09")).toBeNull();
  });

  it("invites a returning student to set up the new semester, once", async () => {
    const jan = new Date("2027-01-12T20:00:00Z");
    const sid = person({ now: jan, activeDaysAgo: 3 });
    course(sid, { termStartDate: "2026-09-01" });
    await tick(jan);
    expect(sent.map((m) => m.subject)).toEqual(["New semester? Set up Spring 2027 in 5 minutes"]);
    sent = [];
    await tick(new Date(jan.getTime() + 3 * D));
    expect(sent).toHaveLength(0);
  });

  it("does not, when they already added courses for the new term", async () => {
    const jan = new Date("2027-01-12T20:00:00Z");
    const sid = person({ now: jan, activeDaysAgo: 3 });
    course(sid, { termStartDate: "2027-01-10" });
    await tick(jan);
    expect(sent.filter((m) => m.subject.startsWith("New semester"))).toHaveLength(0);
  });

  it("recaps a semester a week after it ended", async () => {
    const sid = person({ activeDaysAgo: 3 });
    const sem = db.insert(semesters).values({ studentId: sid, name: "Fall 2026" }).returning().get();
    const c = course(sid, {
      semesterId: sem.id,
      termStartDate: "2026-08-01",
      gradedCredits: 3,
      targetGrade: "A",
      goalSetAt: new Date("2026-09-01"),
    });
    const cat = db.insert(gradingCategories).values({ courseId: c.id, name: "All", weight: 100 }).returning().get();
    db.insert(assignments)
      .values({
        courseId: c.id,
        categoryId: cat.id,
        title: "Final",
        dueAt: new Date(WED.getTime() - 9 * D),
        pointsPossible: 100,
        score: 92,
        status: "graded",
        gradedAt: new Date(WED.getTime() - 8 * D),
      })
      .run();
    await tick(WED);
    const recap = sent.find((m) => m.subject.includes("recap"));
    expect(recap?.subject ?? sent.map((m) => m.subject).join("|")).toMatch(/^Your Fall 2026 recap/);
  });
});

describe("one email at a time", () => {
  it("when several qualify, sends the most important and holds the rest", async () => {
    const sid = person({ activeDaysAgo: 5 });
    const c = course(sid);
    db.insert(assignments)
      .values({ courseId: c.id, title: "Midterm exam", dueAt: new Date(WED.getTime() + 30 * H), pointsPossible: 100 })
      .run();
    db.insert(syncState)
      .values({ studentId: sid, source: "canvas", lastSyncedAt: new Date(WED.getTime() - 3 * D), lastError: "401" })
      .run();
    await tick(WED);
    expect(sent.map((m) => m.subject)).toEqual(["Your grades stopped updating"]);
    expect(
      db
        .select()
        .from(emailSends)
        .all()
        .some((r) => r.kind === "deadline_heads_up"),
    ).toBe(false);
  });
});
