import { describe, expect, it } from "vitest";
import { DEFAULT_SCALE_ROWS } from "@/shared/gpa";
import { gradebookAudit } from "@/features/data/lib/audit";
import { submissionTiming } from "@/features/insights/lib/canvas-data";
import { crunchPenalty, earlyWarning, journalInsights } from "@/features/insights/lib/drivers";
import { buildHeadline, whatsWorking, type HeadlineInputs } from "./headline";
import { focusRanking, topPriority } from "@/features/planner/lib/next";
import { personalRecords } from "@/features/insights/lib/records";
import { computeStanding } from "./standing";
import {
  buildEmptySemester,
  buildSemester,
  course,
  FIXTURE_START,
  FIXTURE_TIME_ZONE,
  type ItemSpec,
} from "@/shared/stats/test-fixtures";
import type { StatsCourse } from "@/shared/stats/types";

const ctx = { timeZone: FIXTURE_TIME_ZONE, semesterStart: FIXTURE_START };
const now = new Date("2026-12-04T12:00:00Z");

function inputsFor(courses: StatsCourse[]): HeadlineInputs {
  return {
    standing: computeStanding(courses, ctx),
    records: personalRecords(courses, ctx),
    audit: gradebookAudit(courses, { ...ctx, now }),
    earlyWarning: earlyWarning(courses, [], ctx, now),
    focus: focusRanking(courses, DEFAULT_SCALE_ROWS, ctx),
    timing: submissionTiming(courses, ctx),
    crunch: crunchPenalty(courses, [], ctx),
    journal: journalInsights(courses, [], ctx),
  };
}

function simple(id: string, percents: (number | null)[]) {
  return course(id, id.toUpperCase(), "#000", {
    credits: 3,
    categories: [{ name: "Homework", weight: 100 }],
    items: percents.map((percent, i): ItemSpec => ({
      title: `${id}-${i + 1}`,
      category: "Homework",
      percent,
      week: i + 1,
    })),
  });
}

describe("buildHeadline", () => {
  it("shows nothing for an empty semester", () => {
    expect(buildHeadline(inputsFor(buildEmptySemester()), 0)).toEqual({
      win: null,
      heads: null,
      doThis: null,
      working: null,
    });
  });

  it("never headlines a finding built from fewer than 5 scores", () => {
    const h = buildHeadline(inputsFor([simple("a", [70, 90, 95])]), 3);
    expect(h.win).toBeNull();
    expect(h.heads).toBeNull();
  });

  it("calls out the most improved course as the win, and a slipping one as the heads up", () => {
    const up = simple("up", [60, 62, 64, 85, 90, 95, null, null]);
    const down = simple("down", [95, 92, 90, 88, 80, 70, 65, null]);
    const h = buildHeadline(inputsFor([up, down]), 13);
    expect(h.win).toMatchObject({ kind: "improved", courseId: up.id });
    expect(h.win!.title).toContain("UP");
    expect(h.heads).toMatchObject({ kind: "slipping", courseId: down.id });
    expect(h.heads!.title).toContain("DOWN");
  });

  it("prefers the more trusted candidate even when a lower-priority kind would normally win", () => {
    // "improved" has 6 scores behind it (low); a rising course with 30+ scores is "high" confidence.
    const small = simple("small", [60, 62, 64, 85, 90, 95]);
    const big = simple(
      "big",
      Array.from({ length: 32 }, (_, i) => (i < 27 ? 80 : 95)),
    );
    const h = buildHeadline(inputsFor([small, big]), 38);
    expect(h.win).toMatchObject({ kind: "rising", courseId: big.id, confidence: "high" });
  });

  it("suggests the course within reach of its next letter for Do this", () => {
    const c = simple("a", [88, 86, 87, 89, 88, 90, null, null, null, null]);
    const h = buildHeadline(inputsFor([c]), 6);
    expect(h.doThis).not.toBeNull();
    expect(h.doThis!.title).toMatch(/^Aim for a /);
    expect(h.doThis!.courseId).toBe(c.id);
  });

  it("gives every insight one next step: its own link when it has one, else the statistic behind it", () => {
    const up = simple("up", [60, 62, 64, 85, 90, 95, null, null]);
    const down = simple("down", [95, 92, 90, 88, 80, 70, 65, null]);
    const h = buildHeadline(inputsFor([up, down]), 13);
    expect(h.win!.action).toEqual({ href: "/planner/insights#grade-over-time", label: "See the climb" });
    expect(h.heads!.action).toEqual({ href: "/planner/plan?view=week", label: "See your plan" });
    // Do this already carries the ranking link, and that is its action.
    expect(h.doThis!.action).toEqual(h.doThis!.link);
  });

  it("works on the realistic semester without throwing", () => {
    const h = buildHeadline(inputsFor(buildSemester()), 30);
    for (const card of [h.win, h.heads, h.doThis]) if (card) expect(card.title.length).toBeGreaterThan(0);
  });
});

describe("whatsWorking", () => {
  const timing = (a: number, b: number) => ({
    buckets: [
      { id: "same-day" as const, label: "2–24 hours early", count: 6, avg: a },
      { id: "early" as const, label: "3+ days early", count: 7, avg: b },
    ],
    sample: 13,
    takeaway: null,
  });
  const noCrunch = { busy: null, light: null, gap: null, busyWeeks: 0, takeaway: null, sample: 0 };
  const noJournal = { tags: [], takeaway: null, sample: 0 };

  it("is null when no pattern clears its bar", () => {
    expect(whatsWorking({ timing: timing(90, 91), crunch: noCrunch, journal: noJournal })).toBeNull();
  });

  it("combines timing, workload and journal patterns, with the smallest sample", () => {
    const w = whatsWorking({
      timing: timing(90, 97),
      crunch: { ...noCrunch, busy: { avg: 91, n: 8 }, light: { avg: 92, n: 12 }, gap: -1, sample: 20 },
      journal: { tags: [{ tag: "Slept well", entries: 4, scores: 6, delta: 3.4 }], takeaway: null, sample: 6 },
    });
    expect(w!.sentence).toBe(
      'You score best when you hand work in 3+ days early; busy weeks haven\'t dragged your scores down; the week after a "Slept well" entry runs above your normal.',
    );
    expect(w!.figures.map((f) => f.value)).toEqual(["97%", "91% vs 92%", "+3.4 pts"]);
    expect(w!.sample).toBe(6);
    expect(w!.confidence).toBe("low");
  });

  it("leaves out busy weeks when they cost real points", () => {
    const w = whatsWorking({
      timing: timing(90, 97),
      crunch: { ...noCrunch, busy: { avg: 80, n: 8 }, light: { avg: 92, n: 12 }, gap: -12, sample: 20 },
      journal: noJournal,
    });
    expect(w!.sentence).not.toContain("busy");
  });
});

describe("outliers in the summary", () => {
  it("never makes a likely mistake the biggest risk (the Checks tab mentions it instead)", () => {
    const c = simple("odd", [92, 95, 90, 94, 93, 91, 96, 0]);
    const inputs = inputsFor([c]);
    expect(inputs.audit.findings.some((f) => f.check === "outlier")).toBe(true);
    const h = buildHeadline(inputs, 8);
    expect(h.heads?.kind).not.toBe("audit");
    expect(h.heads?.title ?? "").not.toMatch(/far below/i);
  });
});

describe("one priority ranking for Home and Planner", () => {
  // topPriority is the one pick both use: Home's Do this card and the Planner's focus list.
  const semesters: [string, StatsCourse[]][] = [
    ["the shared fixture semester", buildSemester()],
    [
      "a within-reach course and a stretch course",
      [simple("a", [60, 80, 90, 90, 90, null, null]), simple("b", [70, 72, 75, 78, 80, 82, null])],
    ],
    ["too few scores anywhere", [simple("a", [80, 85]), simple("b", [90])]],
    ["an empty semester", buildEmptySemester()],
  ];

  for (const [name, courses] of semesters) {
    it(`names the same top course on both for ${name}`, () => {
      const inputs = inputsFor(courses);
      const doThis = buildHeadline(inputs, 99).doThis;
      const top = topPriority(inputs.focus);
      expect(doThis?.courseId ?? null).toBe(top?.courseId ?? null);
      if (top) expect(doThis!.title).toBe(`Aim for a ${top.nextLetter} in ${top.code}`);
    });
  }

  it("has a top course to compare on the fixture semesters that have enough scores", () => {
    expect(topPriority(inputsFor(semesters[1][1]).focus)).not.toBeNull();
  });
});
