import { describe, expect, it } from "vitest";
import { ymdInTz } from "@/lib/dates";
import {
  bounceBack,
  crunchPenalty,
  earlyWarning,
  examVsHomework,
  journalInsights,
  loadedWeeks,
  spillover,
} from "./drivers";
import type { JournalEntryView } from "./journal-view";
import {
  at,
  buildEmptySemester,
  buildSemester,
  course,
  FIXTURE_START,
  FIXTURE_TIME_ZONE,
  type ItemSpec,
} from "./test-fixtures";

const ctx = { timeZone: FIXTURE_TIME_ZONE, semesterStart: FIXTURE_START };

/** A one-category course built from a list of scores, one per week. */
function simple(id: string, category: string, percents: (number | null)[], startWeek = 1, titlePrefix = "Item") {
  return course(id, id.toUpperCase(), "#000000", {
    credits: 3,
    categories: [{ name: category, weight: 100 }],
    items: percents.map((percent, i): ItemSpec => ({
      title: `${titlePrefix} ${i + 1}`,
      category,
      percent,
      week: startWeek + i,
    })),
  });
}

describe("examVsHomework", () => {
  const result = examVsHomework(buildSemester(), ctx);
  const row = (code: string) => result.rows.find((r) => r.code === code);

  it("compares each course's exam average with its homework average", () => {
    expect(row("MKT 201")!.exam.avg).toBeCloseTo(73.5);
    expect(row("MKT 201")!.homework.avg).toBeCloseTo(589 / 6);
    expect(row("MKT 201")!.gap).toBeCloseTo(73.5 - 589 / 6);
    expect(row("ECON 101")!.exam).toEqual({ avg: 84, n: 1 });
  });

  it("leaves extra credit out of the homework average", () => {
    // FIN's problem sets are 96 to 74; the 10/10 extra credit would lift the average above 85.5.
    expect(row("FIN 301")!.homework.avg).toBeCloseTo(85.5);
  });

  it("skips a course with no exams or too little homework", () => {
    expect(row("SEM 100")).toBeUndefined();
    expect(row("NEW 101")).toBeUndefined();
  });

  it("puts the biggest shortfall first and pools every score for the overall gap", () => {
    expect(result.rows[0].code).toBe("MKT 201");
    expect(result.overall!.exam).toEqual({ avg: 77.75, n: 4 });
    expect(result.overall!.homework.n).toBe(18);
    expect(result.overall!.gap).toBeCloseTo(77.75 - 1667 / 18);
    expect(result.takeaway).toBe("Exams run 14.9 pts below homework.");
  });

  it("says nothing without enough work, and names a near-tie as a tie", () => {
    expect(examVsHomework(buildEmptySemester(), ctx).overall).toBeNull();
    const even = [
      course("a", "A", "#000", {
        credits: 3,
        categories: [
          { name: "Homework", weight: 50 },
          { name: "Exams", weight: 50 },
        ],
        items: [
          { title: "H1", category: "Homework", percent: 90, week: 1 },
          { title: "H2", category: "Homework", percent: 90, week: 2 },
          { title: "H3", category: "Homework", percent: 90, week: 3 },
          { title: "E1", category: "Exams", percent: 90, week: 4 },
          { title: "E2", category: "Exams", percent: 90.4, week: 5 },
        ],
      }),
    ];
    expect(examVsHomework(even, ctx).takeaway).toBe("Your exams and homework score about the same.");
  });
});

describe("crunchPenalty", () => {
  it("compares work due in the Calendar's heavy weeks with the rest", () => {
    // Week 8 holds two exams (ECON and FIN midterms), so it is heavy: scores 84, 90 and 80 are due then.
    const result = crunchPenalty(buildSemester(), [], ctx);
    expect(result.heavyWeeks).toBeGreaterThanOrEqual(1);
    expect(result.heavy).toEqual({ avg: (84 + 90 + 80) / 3, n: 3 });
    expect(result.light!.n).toBe(result.sample - 3);
    expect(result.gap).toBeCloseTo(result.heavy!.avg - result.light!.avg);
  });

  it("counts exam key dates toward a heavy week, as the Calendar does", () => {
    const semester = [simple("a", "Homework", [90, 90, 90, 70, 70, 70, 90, 90])];
    // Nothing is heavy by itself: one item a week.
    expect(crunchPenalty(semester, [], ctx).heavy).toBeNull();
    // Two exam key dates in week 4 make it heavy; but 1 score is under the minimum group, so still null.
    expect(crunchPenalty(semester, ["2026-09-22", "2026-09-23"], ctx).heavy).toBeNull();
  });

  it("needs enough scores on both sides", () => {
    expect(crunchPenalty(buildEmptySemester(), [], ctx)).toMatchObject({ heavy: null, light: null, gap: null });
    expect(crunchPenalty(buildSemester().slice(4), [], ctx).takeaway).toBeNull();
  });

  it("phrases a drop and a tie", () => {
    // Items 1 hour each; 20 estimated-hour items in weeks 3, 4, 5 make those weeks heavy.
    const items: ItemSpec[] = [];
    for (let w = 1; w <= 8; w++) {
      const heavy = w >= 3 && w <= 5;
      for (let k = 0; k < (heavy ? 18 : 1); k++) {
        items.push({ title: `Task ${w}-${k}`, category: "Homework", percent: heavy ? 70 : 90, week: w });
      }
    }
    const busy = [course("b", "B", "#000", { credits: 3, categories: [{ name: "Homework", weight: 100 }], items })];
    const result = crunchPenalty(busy, [], ctx);
    expect(result.heavyWeeks).toBe(3);
    expect(result.gap).toBeCloseTo(-20);
    expect(result.takeaway).toBe("Work due in heavy weeks scores 20.0 pts lower.");
  });
});

describe("bounceBack", () => {
  const c = simple("a", "Homework", [90, 70, 85, 60, 80, 95, 65, 88]);

  it("averages the change after each score below the course average", () => {
    // Average 79.125. Below it: 70 (next 85), 60 (next 80), 65 (next 88).
    const result = bounceBack([c], ctx);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].times).toBe(3);
    expect(result.rows[0].change).toBeCloseTo((15 + 20 + 23) / 3);
  });

  it("ignores a low score that is the last one", () => {
    const last = simple("a", "Homework", [90, 95, 92, 94, 96, 40]);
    expect(bounceBack([last], ctx).rows).toEqual([]);
  });

  it("names the best and weakest course", () => {
    const stuck = simple("b", "Homework", [90, 60, 55, 50, 85, 95, 90, 45, 40]);
    const result = bounceBack([c, stuck], ctx);
    expect(result.best!.code).toBe("A");
    expect(result.weakest!.code).toBe("B");
    expect(result.takeaway).toContain("best in A");
    expect(result.takeaway).toContain("least in B");
  });

  it("needs three low scores in a course", () => {
    expect(bounceBack(buildSemester(), ctx).rows.every((r) => r.times >= 3)).toBe(true);
    expect(bounceBack(buildEmptySemester(), ctx).takeaway).toBeNull();
  });
});

describe("spillover", () => {
  /** A has an exam in weeks 2, 4 and 6; B scores 70 in those weeks and 90 in the others. */
  function pair() {
    const items: ItemSpec[] = [];
    for (let w = 1; w <= 8; w++) {
      items.push({ title: `Reading ${w}`, category: "Work", percent: 90, week: w });
      if (w % 2 === 0 && w <= 6) items.push({ title: `Exam ${w}`, category: "Work", percent: 90, week: w });
    }
    const a = course("a", "A", "#111", { credits: 3, categories: [{ name: "Work", weight: 100 }], items });
    const b = simple("b", "Homework", [90, 70, 90, 70, 90, 70, 90, 90]);
    return [a, b];
  }

  it("finds the weeks a course is loaded: an exam, or more hours than usual", () => {
    expect([...loadedWeeks(pair()[0], ctx)].sort((x, y) => x - y)).toEqual([2, 4, 6]);
  });

  it("compares another course's scores in those weeks with its scores in the rest", () => {
    const result = spillover(pair(), ctx);
    const top = result.pairs[0];
    expect(top.from.code).toBe("A");
    expect(top.to.code).toBe("B");
    expect(top.loaded).toEqual({ avg: 70, n: 3 });
    expect(top.other).toEqual({ avg: 90, n: 5 });
    expect(top.gap).toBeCloseTo(-20);
    expect(result.takeaway).toBe("Your B scores run 20.0 pts lower in weeks when A is loaded.");
  });

  it("shows at most two pairs and skips pairs below the minimum sample", () => {
    expect(spillover(pair(), ctx).pairs.length).toBeLessThanOrEqual(2);
    expect(spillover(buildEmptySemester(), ctx).pairs).toEqual([]);
    expect(spillover([pair()[0]], ctx).pairs).toEqual([]);
  });

  it("calls a small gap no clear effect", () => {
    const flat = [pair()[0], simple("b", "Homework", [80, 80, 80, 80, 80, 80, 80, 80])];
    expect(spillover(flat, ctx).takeaway).toBe("No course's busy weeks clearly affect your other courses.");
  });
});

describe("earlyWarning", () => {
  const now = at(8, 1);
  /** Homework 90 x4 (weeks 1 to 4), quizzes 88, 82, 79 (weeks 2, 4, 6), an exam in week 7 scoring 85. */
  function prep(extra: ItemSpec[] = []) {
    return course("p", "PREP 101", "#000", {
      credits: 3,
      categories: [
        { name: "Homework", weight: 30 },
        { name: "Quizzes", weight: 30 },
        { name: "Exams", weight: 40 },
      ],
      items: [
        ...[1, 2, 3, 4].map((w): ItemSpec => ({ title: `HW ${w}`, category: "Homework", percent: 90, week: w })),
        { title: "Quiz 1", category: "Quizzes", percent: 88, week: 2 },
        { title: "Quiz 2", category: "Quizzes", percent: 82, week: 4 },
        { title: "Quiz 3", category: "Quizzes", percent: 79, week: 6 },
        { title: "Exam 1", category: "Exams", percent: 85, week: 7 },
        ...extra,
      ],
    });
  }

  it("compares the quiz and homework average before an exam with the exam score", () => {
    const row = earlyWarning([prep()], [], ctx, now).rows[0];
    expect(row.exams).toHaveLength(1);
    expect(row.exams[0].before.n).toBe(7); // 4 homework + 3 quizzes
    expect(row.exams[0].before.avg).toBeCloseTo((360 + 249) / 7);
    expect(row.exams[0].diff).toBeCloseTo(85 - 609 / 7);
    expect(row.exams[0].predicted).toBe(true);
  });

  it("flags a course whose last 3 quizzes fell and whose exam is coming up", () => {
    const upcoming = prep([{ title: "Exam 2", category: "Exams", percent: null, week: 12 }]);
    const result = earlyWarning([upcoming], [], ctx, now);
    const row = result.rows[0];
    expect(row.quizSlide).toEqual({ scores: [88, 82, 79], drop: 9 });
    expect(row.upcomingExam).toEqual({ title: "Exam 2", date: "2026-11-19" });
    expect(row.warning).toBe(true);
    expect(result.takeaway).toContain("PREP 101: your last 3 quizzes fell 9.0 pts and Exam 2 is on");
  });

  it("uses an exam key date as the coming exam, and ignores one that has passed", () => {
    const keyed = (date: string) => [{ courseId: "p", title: "Midterm", date }];
    expect(earlyWarning([prep()], keyed("2026-11-02"), ctx, now).rows[0].warning).toBe(true);
    expect(earlyWarning([prep()], keyed("2026-09-30"), ctx, now).rows[0].warning).toBe(false);
  });

  it("does not warn without an exam ahead, or when the quizzes are steady", () => {
    expect(earlyWarning([prep()], [], ctx, now).rows[0].warning).toBe(false);
    const steady = course("s", "STEADY", "#000", {
      credits: 3,
      categories: [{ name: "Quizzes", weight: 100 }],
      items: [90, 91, 90, 92].map((p, i): ItemSpec => ({
        title: `Quiz ${i + 1}`,
        category: "Quizzes",
        percent: p,
        week: 2 + i,
      })),
    });
    expect(earlyWarning([steady], [{ courseId: "s", title: "Final", date: "2026-12-01" }], ctx, now).rows).toEqual([]);
  });

  it("flags work that did not predict the exam", () => {
    const surprise = course("x", "X", "#000", {
      credits: 3,
      categories: [
        { name: "Homework", weight: 50 },
        { name: "Exams", weight: 50 },
      ],
      items: [
        { title: "HW 1", category: "Homework", percent: 95, week: 1 },
        { title: "HW 2", category: "Homework", percent: 95, week: 2 },
        { title: "Exam 1", category: "Exams", percent: 70, week: 4 },
      ],
    });
    const result = earlyWarning([surprise], [], ctx, now);
    expect(result.rows[0].exams[0].predicted).toBe(false);
    expect(result.examsPredicted).toBe(0);
    expect(result.takeaway).toBe("Your quizzes and homework predicted your exam score within 4 pts in 0 of 1 exam.");
  });

  it("needs two quiz or homework scores before the exam", () => {
    const thin = course("t", "T", "#000", {
      credits: 3,
      categories: [
        { name: "Homework", weight: 50 },
        { name: "Exams", weight: 50 },
      ],
      items: [
        { title: "HW 1", category: "Homework", percent: 95, week: 1 },
        { title: "Exam 1", category: "Exams", percent: 70, week: 4 },
      ],
    });
    expect(earlyWarning([thin], [], ctx, now).rows).toEqual([]);
  });
});

describe("journalInsights", () => {
  function entry(overrides: Partial<JournalEntryView> & { at: number }): JournalEntryView {
    return {
      id: "e",
      number: 1,
      note: "n",
      tag: "Travel",
      impact: null,
      courseIds: [],
      day: ymdInTz(new Date(overrides.at), FIXTURE_TIME_ZONE),
      endDay: null,
      ...overrides,
    };
  }
  // Three courses; each averages 80 over weeks 1 to 6, except the work due in week 3 is 70.
  const courses = ["a", "b", "c"].map((id) =>
    simple(
      id,
      "Homework",
      [85, 85, 70, 85, 85, 70].map((p, i) => (i === 2 ? 70 : p === 70 ? 75 : p)),
    ),
  );

  it("compares work due in the week after an entry with the student's normal in that course", () => {
    const result = journalInsights(courses, [entry({ at: at(3, 0).getTime() })], ctx);
    const normal = (85 * 4 + 70 + 75) / 6;
    expect(result.tags).toHaveLength(1);
    expect(result.tags[0]).toMatchObject({ tag: "Travel", entries: 1, scores: 3 });
    expect(result.tags[0].delta).toBeCloseTo(70 - normal);
    expect(result.takeaway).toContain("Travel");
    expect(result.sample).toBe(3);
  });

  it("counts the same piece of work once when two entries share a tag", () => {
    const twice = journalInsights(
      courses,
      [entry({ id: "1", at: at(3, 0).getTime() }), entry({ id: "2", at: at(3, 1).getTime() })],
      ctx,
    );
    expect(twice.tags[0].entries).toBe(2);
    expect(twice.tags[0].scores).toBe(3);
  });

  it("only looks at the courses an entry is about", () => {
    const one = journalInsights(courses, [entry({ at: at(3, 0).getTime(), courseIds: ["a"] })], ctx);
    expect(one.tags).toEqual([]); // 1 score is under the minimum
    const all = journalInsights(courses, [entry({ at: at(3, 0).getTime(), courseIds: ["a", "b", "c"] })], ctx);
    expect(all.tags[0].scores).toBe(3);
  });

  it("ignores work due before the entry or more than a week after it", () => {
    expect(journalInsights(courses, [entry({ at: at(6, 4).getTime() })], ctx).tags).toEqual([]);
  });

  it("says nothing without entries or with too little work", () => {
    expect(journalInsights(courses, [], ctx)).toEqual({ tags: [], takeaway: null, sample: 0 });
    expect(journalInsights([], [entry({ at: at(3, 0).getTime() })], ctx).tags).toEqual([]);
  });
});
