import { describe, expect, it } from "vitest";
import { currentGrade } from "@/shared/grades";
import {
  computeStanding,
  consistencyOf,
  inOrder,
  letterGap,
  momentumOf,
  standingTakeaway,
  type StandingRow,
} from "./standing";
import {
  buildEmptySemester,
  buildSemester,
  buildSingleCourseSemester,
  FIXTURE_START,
  FIXTURE_TIME_ZONE,
} from "@/shared/stats/test-fixtures";
import { DEFAULT_GRADE_SCALE } from "@/shared/config";
import { scoredItems } from "@/shared/stats/scored-items";

const ctx = { timeZone: FIXTURE_TIME_ZONE, semesterStart: FIXTURE_START };
const result = computeStanding(buildSemester(), ctx);
const row = (code: string): StandingRow => result.rows.find((r) => r.code === code)!;

describe("letterGap", () => {
  const scale = DEFAULT_GRADE_SCALE;

  it("gives the points to the next letter and the cushion above the current cutoff", () => {
    const g = letterGap(91.2, scale);
    expect(g.letter).toBe("A-");
    expect(g.nextLetter).toBe("A");
    expect(g.gapToNext).toBeCloseTo(1.8);
    expect(g.cushion).toBeCloseTo(1.2);
    expect(g.lowerLetter).toBe("B+");
  });

  it("has no next letter at the top letter", () => {
    const g = letterGap(95, scale);
    expect(g.nextLetter).toBeNull();
    expect(g.gapToNext).toBeNull();
    expect(g.cushion).toBeCloseTo(2);
  });

  it("has no cushion at the lowest letter", () => {
    const g = letterGap(50, scale);
    expect(g.letter).toBe("F");
    expect(g.gapToNext).toBeCloseTo(10);
    expect(g.cushion).toBeNull();
  });

  it("treats a grade sitting exactly on a cutoff as that letter, with no cushion", () => {
    const g = letterGap(93, scale);
    expect(g.letter).toBe("A");
    expect(g.cushion).toBeCloseTo(0);
  });

  it("is empty without a grade", () => {
    expect(letterGap(null, scale)).toEqual({
      letter: null,
      nextLetter: null,
      gapToNext: null,
      cushion: null,
      lowerLetter: null,
    });
  });
});

describe("momentumOf and consistencyOf", () => {
  it("need at least 5 scores", () => {
    expect(momentumOf([90, 90, 90, 90])).toBeNull();
    expect(consistencyOf([90, 80, 70, 60])).toBeNull();
  });

  it("compares the last 3 scores with the average of all of them", () => {
    expect(momentumOf([80, 80, 80, 90, 95, 95])?.kind).toBe("rising");
    expect(momentumOf([90, 90, 90, 80, 75, 70])?.kind).toBe("slipping");
    expect(momentumOf([85, 86, 84, 85, 86, 85])?.kind).toBe("flat");
  });

  it("calls a tight spread Steady and a wide one Up-and-down", () => {
    expect(consistencyOf([90, 92, 88, 91, 89])?.kind).toBe("steady");
    expect(consistencyOf([100, 55, 98, 60, 95])?.kind).toBe("up-and-down");
  });
});

describe("inOrder", () => {
  it("sorts by when the scores were posted and leaves extra credit out", () => {
    const fin = buildSemester().find((c) => c.code === "FIN 301")!;
    const ordered = inOrder(scoredItems(fin, ctx));
    expect(ordered.some((s) => s.isExtraCredit)).toBe(false);
    const times = ordered.map((s) => (s.gradedAt ?? s.dueAt)!.getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });
});

describe("computeStanding on the test semester", () => {
  it("has a row for every course, with the engine's own grade", () => {
    expect(result.rows.map((r) => r.code)).toEqual(["ECON 101", "MKT 201", "FIN 301", "SEM 100", "NEW 101"]);
    const econ = buildSemester()[0];
    expect(row("ECON 101").percent).toBeCloseTo(currentGrade(econ.input).percent!);
  });

  it("counts how much of each course's weight has a grade", () => {
    // Homework 15 of 20, quizzes 15 of 20 (the dropped quiz is left out), midterm 25 of 25, nothing in the final or participation.
    expect(row("ECON 101").gradedShare).toBeCloseTo(55);
    expect(row("ECON 101").unposted.map((u) => u.name)).toEqual(["Final Exam", "Participation"]);
    expect(row("ECON 101").unposted[0].share).toBeCloseTo(30);
    // Homework 30, exams 2 of 3 = 33.3, project 1 of 2 = 10 (a missing assignment counts as graded).
    expect(row("MKT 201").gradedShare).toBeCloseTo(73.33, 1);
    // Problem sets 40 and midterm 30 are in; the final is not. Extra credit adds nothing.
    expect(row("FIN 301").gradedShare).toBeCloseTo(70);
  });

  it("handles a course with nothing graded yet", () => {
    const fresh = row("NEW 101");
    expect(fresh.percent).toBeNull();
    expect(fresh.letter).toBeNull();
    expect(fresh.standing).toBe("no-data");
    expect(fresh.gradedShare).toBe(0);
    expect(fresh.unposted.map((u) => u.name)).toEqual(["Homework", "Exams"]);
    expect(fresh.momentum).toBeNull();
    expect(fresh.consistency).toBeNull();
    expect(fresh.gapToNext).toBeNull();
  });

  it("measures a Pass / Fail course from its passing line", () => {
    const sem = row("SEM 100");
    expect(sem.passFail).toBe(true);
    expect(sem.nextLetter).toBeNull();
    expect(sem.gapToNext).toBeNull();
    expect(sem.cushion).toBeCloseTo(sem.percent! - 60);
    expect(sem.gradedShare).toBeCloseTo(50);
    expect(sem.unposted.map((u) => u.name)).toEqual(["Participation"]);
  });

  it("shows work that is submitted but not graded as pending", () => {
    const [econ] = buildSemester();
    const withPending = {
      ...econ,
      input: {
        ...econ.input,
        items: econ.input.items.map((i) => (i.id === "econ-a6" ? { ...i, status: "submitted" as const } : i)),
      },
    };
    // Homework 7 is one of the 8 homework items worth 2.5 each: 2.5 of 20 homework weight.
    expect(computeStanding([withPending], ctx).rows[0].pendingShare).toBeCloseTo(2.5);
    expect(row("ECON 101").pendingShare).toBe(0);
  });

  it("reads momentum and consistency from the scores", () => {
    expect(row("ECON 101").momentum?.kind).toBe("flat");
    expect(row("FIN 301").momentum?.kind).toBe("slipping");
    // MKT 201's missing 0% "Pitch" sits far below its other scores, so it is left out as a likely placeholder.
    expect(row("MKT 201").momentum?.kind).toBe("flat");
    expect(row("SEM 100").momentum).toBeNull(); // only two scores
    expect(row("ECON 101").consistency?.kind).toBe("steady");
    expect(row("MKT 201").consistency?.kind).toBe("up-and-down");
  });

  it("totals the graded share across courses, each course counting the same", () => {
    const shares = result.rows.map((r) => r.gradedShare);
    expect(result.total!.gradedShare).toBeCloseTo(shares.reduce((s, v) => s + v, 0) / shares.length);
    expect(result.total!.gradedShare).toBeGreaterThan(0);
    expect(result.total!.gradedShare).toBeLessThan(100);
  });

  it("tallies what is left by kind of work, and says it in one sentence", () => {
    const left = result.remainingByType.reduce((s, r) => s + r.share, 0);
    expect(left).toBeCloseTo(100 - result.total!.gradedShare);
    expect(result.takeaway).toMatch(/^Only \d+% of your grades are in, and .+ (make|makes) up /);
  });

  it("copes with one course and with none", () => {
    const one = computeStanding(buildSingleCourseSemester(), ctx);
    expect(one.rows).toHaveLength(1);
    expect(one.total!.gradedShare).toBeCloseTo(55);
    const none = computeStanding(buildEmptySemester(), ctx);
    expect(none.rows).toEqual([]);
    expect(none.total).toBeNull();
    expect(none.takeaway).toBeNull();
  });
});

describe("standingTakeaway", () => {
  it("says most of what's left when one kind of work is over half of it", () => {
    expect(
      standingTakeaway(64, [
        { type: "exam", share: 24 },
        { type: "homework", share: 12 },
      ]),
    ).toBe("Only 64% of your grades are in, and exams make up most of what's left.");
  });

  it("says the biggest piece when no kind is over half", () => {
    expect(
      standingTakeaway(40, [
        { type: "homework", share: 20 },
        { type: "exam", share: 20 },
        { type: "quiz", share: 20 },
      ]),
    ).toBe("Only 40% of your grades are in, and homework makes up the biggest piece of what's left.");
  });

  it("handles nearly done and completely done", () => {
    expect(standingTakeaway(90, [{ type: "exam", share: 10 }])).toBe(
      "90% of your grades are in, so little is left to change.",
    );
    expect(standingTakeaway(100, [])).toBe("All of your grades are in.");
  });
});
