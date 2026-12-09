import { describe, expect, it } from "vitest";
import { dueNotifications, NOTIFICATION_CHOICES, semesterEnd, withoutTurnedOff, type DueInput } from "./due";

const D = (s: string) => new Date(`${s}T12:00:00Z`);
const base: DueInput = {
  now: D("2026-12-20"),
  timeZone: "UTC",
  semesters: [],
  lastTranscriptAt: null,
  deadlines: [],
  grades: [],
  canvas: null,
};

describe("semesterEnd", () => {
  it("is the later of the last due date and start plus 16 weeks", () => {
    expect(
      semesterEnd({ start: D("2026-08-24"), lastDue: D("2026-12-01") })
        ?.toISOString()
        .slice(0, 10),
    ).toBe("2026-12-14");
    expect(
      semesterEnd({ start: D("2026-08-24"), lastDue: D("2026-12-18") })
        ?.toISOString()
        .slice(0, 10),
    ).toBe("2026-12-18");
    expect(semesterEnd({ start: null, lastDue: null })).toBeNull();
  });
});

describe("transcript reminder", () => {
  const fall = { id: "f", name: "Fall 2026", start: D("2026-08-24"), lastDue: D("2026-12-15") };
  const summer = { id: "s", name: "Summer 2026", start: D("2026-05-25"), lastDue: D("2026-08-10") };

  it("appears once a semester has ended with no transcript since", () => {
    const r = dueNotifications({ ...base, semesters: [fall] });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ key: "transcript:f", kind: "transcript", href: "/settings/uploads" });
  });
  it("waits while the semester is still running", () => {
    expect(dueNotifications({ ...base, now: D("2026-11-01"), semesters: [fall] })).toEqual([]);
  });
  it("goes away once a transcript is applied after the semester ended", () => {
    expect(dueNotifications({ ...base, semesters: [fall], lastTranscriptAt: D("2026-12-19") })).toEqual([]);
    expect(dueNotifications({ ...base, semesters: [fall], lastTranscriptAt: D("2026-10-01") })).toHaveLength(1);
  });
  it("only mentions the newest ended semester", () => {
    const r = dueNotifications({ ...base, semesters: [summer, fall] });
    expect(r.map((n) => n.key)).toEqual(["transcript:f"]);
  });
});

describe("deadlines, grades and Canvas", () => {
  const exam = { id: "a", courseId: "c", course: "CHEM 201", title: "Final Exam", exam: true, share: 25 };
  it("flags an exam due within three days, not a far one or a past one", () => {
    const soon = dueNotifications({ ...base, deadlines: [{ ...exam, dueAt: D("2026-12-22") }] });
    expect(soon[0]).toMatchObject({
      key: "deadline:a",
      title: "CHEM 201: Final Exam is due Dec 22",
      body: "Worth 25% of your grade.",
    });
    expect(dueNotifications({ ...base, deadlines: [{ ...exam, dueAt: D("2026-12-30") }] })).toEqual([]);
    expect(dueNotifications({ ...base, deadlines: [{ ...exam, dueAt: D("2026-12-19") }] })).toEqual([]);
  });
  it("flags big non-exam work but not small work", () => {
    const hw = { ...exam, id: "b", exam: false, dueAt: D("2026-12-21") };
    expect(dueNotifications({ ...base, deadlines: [{ ...hw, share: 12 }] })).toHaveLength(1);
    expect(dueNotifications({ ...base, deadlines: [{ ...hw, share: 2 }] })).toEqual([]);
    expect(dueNotifications({ ...base, deadlines: [{ ...hw, share: null }] })).toEqual([]);
  });
  it("flags a course below its goal, keyed by the letter", () => {
    const g = { id: "c", code: "CHEM 201", letter: "B-", goal: "B+", percent: 81, targetPercent: 87 };
    expect(dueNotifications({ ...base, grades: [g] })[0]).toMatchObject({
      key: "grade:c:B-",
      title: "CHEM 201 is at B-, below your B+ goal",
    });
    expect(dueNotifications({ ...base, grades: [{ ...g, percent: 88 }] })).toEqual([]);
    expect(dueNotifications({ ...base, grades: [{ ...g, letter: null, percent: null }] })).toEqual([]);
  });
  it("flags a stale or failed Canvas sync", () => {
    const old = { lastSyncedAt: D("2026-12-15"), lastError: null };
    expect(dueNotifications({ ...base, canvas: old })[0]).toMatchObject({
      key: "canvas:stale",
      title: "Canvas hasn't synced in 5 days",
    });
    expect(dueNotifications({ ...base, canvas: { lastSyncedAt: D("2026-12-19"), lastError: null } })).toEqual([]);
    expect(dueNotifications({ ...base, canvas: { lastSyncedAt: D("2026-12-19"), lastError: "x" } })[0].title).toBe(
      "The last Canvas sync failed",
    );
  });
});

describe("withoutTurnedOff", () => {
  const due = [
    { key: "a", kind: "deadline", title: "A", body: null, href: "/" },
    { key: "b", kind: "grade", title: "B", body: null, href: "/" },
    { key: "c", kind: "canvas", title: "C", body: null, href: "/" },
  ] as const;

  it("keeps everything when nothing is turned off", () => {
    expect(withoutTurnedOff(due, []).map((n) => n.key)).toEqual(["a", "b", "c"]);
  });

  it("drops the kinds the student turned off", () => {
    expect(withoutTurnedOff(due, ["grade", "canvas"]).map((n) => n.key)).toEqual(["a"]);
  });

  it("offers every kind exactly once in Settings", () => {
    const kinds = NOTIFICATION_CHOICES.map((c) => c.kind).sort();
    expect(kinds).toEqual(["canvas", "deadline", "grade", "transcript"]);
  });
});

describe("exam heads-up", () => {
  const exam = { id: "e", courseId: "c", course: "OIM 2000", title: "Midterm", exam: true, share: 25 };
  const at = (days: number) => new Date(base.now.getTime() + days * 86_400_000);
  const body = (needed: NonNullable<DueInput["deadlines"][number]["needed"]>, days = 6) =>
    dueNotifications({ ...base, deadlines: [{ ...exam, dueAt: at(days), needed }] })[0]?.body;

  it("starts seven days ahead for an exam, and still three days ahead for other work", () => {
    expect(dueNotifications({ ...base, deadlines: [{ ...exam, dueAt: at(6.5) }] })).toHaveLength(1);
    expect(dueNotifications({ ...base, deadlines: [{ ...exam, dueAt: at(8) }] })).toEqual([]);
    const hw = { ...exam, id: "h", exam: false, dueAt: at(5) };
    expect(dueNotifications({ ...base, deadlines: [hw] })).toEqual([]);
  });

  it("says what a goal needs, and what holds the current letter when there is no goal", () => {
    expect(body({ kind: "needs", percent: 77.2, label: "B+", goal: true })).toBe(
      "Worth 25% of your grade. To reach your B+ goal you need about 78% on it.",
    );
    expect(body({ kind: "needs", percent: 61, label: "B-", goal: false })).toBe(
      "Worth 25% of your grade. To hold your B- you need about 61% on it.",
    );
    expect(body({ kind: "safe", percent: 0, label: "A-", goal: true })).toBe(
      "Worth 25% of your grade. You're on track for your A- goal.",
    );
  });

  it("is kind when the goal is out of reach", () => {
    const text = body({ kind: "out", percent: 120, label: "A", goal: true });
    expect(text).toContain("Your A goal is a stretch from here");
    expect(text).toContain("every point still helps");
  });

  it("leaves a non-exam without the sentence, and goes away once the exam has passed", () => {
    const hw = {
      ...exam,
      id: "h",
      exam: false,
      dueAt: at(1),
      needed: { kind: "safe", percent: 0, label: "A", goal: true },
    } as const;
    expect(dueNotifications({ ...base, deadlines: [hw] })[0].body).toBe("Worth 25% of your grade.");
    expect(dueNotifications({ ...base, deadlines: [{ ...exam, dueAt: at(-1) }] })).toEqual([]);
  });
});
