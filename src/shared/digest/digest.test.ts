import { describe, expect, it } from "vitest";
import { buildDigest, isDigestHour, snapshotOf, type DigestCourse } from "./digest";

const NOW = new Date("2026-12-13T23:30:00Z"); // Sunday 6:30 pm in New York
const DAY = 24 * 60 * 60_000;
const at = (days: number) => new Date(NOW.getTime() + days * DAY);

const item = (o: Partial<DigestCourse["assignments"][number]>): DigestCourse["assignments"][number] => ({
  title: "HW",
  dueAt: null,
  status: "upcoming",
  score: null,
  pointsPossible: 10,
  gradedAt: null,
  isExtraCredit: false,
  ...o,
});
const course = (o: Partial<DigestCourse>): DigestCourse => ({
  id: "c1",
  code: "OIM 2000",
  percent: 88,
  letter: "B+",
  assignments: [],
  ...o,
});
const base = { now: NOW, timeZone: "America/New_York", since: at(-7), before: null };

describe("buildDigest", () => {
  it("lists work due in the next seven days, soonest first, and skips the rest", () => {
    const d = buildDigest({
      ...base,
      courses: [
        course({
          assignments: [
            item({ title: "Later", dueAt: at(5) }),
            item({ title: "Soon", dueAt: at(1) }),
            item({ title: "Too far", dueAt: at(9) }),
            item({ title: "Past", dueAt: at(-1) }),
            item({ title: "Done", dueAt: at(2), status: "graded", score: 9 }),
            item({ title: "Bonus", dueAt: at(2), isExtraCredit: true }),
          ],
        }),
      ],
    });
    expect(d.due.map((x) => x.title)).toEqual(["Soon", "Later"]);
  });

  it("lists scores posted since the last digest", () => {
    const d = buildDigest({
      ...base,
      courses: [
        course({
          assignments: [
            item({ title: "New", score: 9, status: "graded", gradedAt: at(-2) }),
            item({ title: "Old", score: 7, status: "graded", gradedAt: at(-10) }),
          ],
        }),
      ],
    });
    expect(d.posted).toEqual([{ course: "OIM 2000", title: "New", score: 9, outOf: 10 }]);
  });

  it("reports how a course moved and flags a new letter", () => {
    const before = { c1: { percent: 91, letter: "A-" }, c2: { percent: 80, letter: "B-" } };
    const d = buildDigest({
      ...base,
      before,
      courses: [course({}), course({ id: "c2", code: "ACC 1000", percent: 80.2, letter: "B-" })],
    });
    expect(d.moves).toEqual([{ course: "OIM 2000", from: 91, to: 88, letter: "B+", letterChanged: true }]);
  });

  it("is empty when nothing is due, posted or moved", () => {
    expect(buildDigest({ ...base, courses: [course({})] }).empty).toBe(true);
  });

  it("shows no moves on the first digest", () => {
    expect(buildDigest({ ...base, since: null, courses: [course({})] }).moves).toEqual([]);
  });
});

describe("snapshotOf and isDigestHour", () => {
  it("snapshots percent and letter by course id", () => {
    expect(snapshotOf([course({})])).toEqual({ c1: { percent: 88, letter: "B+" } });
  });

  it("is Sunday 6 to 8 pm where the student is", () => {
    expect(isDigestHour(NOW, "America/New_York")).toBe(true);
    expect(isDigestHour(new Date("2026-12-13T21:30:00Z"), "America/New_York")).toBe(false); // 4:30 pm
    expect(isDigestHour(new Date("2026-12-14T23:30:00Z"), "America/New_York")).toBe(false); // Monday
    expect(isDigestHour(NOW, "America/Los_Angeles")).toBe(false); // 3:30 pm there
  });
});
