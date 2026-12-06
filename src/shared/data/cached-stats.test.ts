import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import * as cached from "./cached-stats";
import { scoredOf } from "./cached-stats";
import type { StatisticsContext } from "./statistics";
import { clearStatsCache, statsCacheInfo } from "@/shared/stats/memo";
import { DEFAULT_SCALE_ROWS } from "@/shared/gpa";
import { ymdInTz } from "@/shared/lib/dates";
import {
  at,
  buildEmptySemester,
  buildSemester,
  buildSingleCourseSemester,
  FIXTURE_START,
  FIXTURE_TIME_ZONE,
} from "@/shared/stats/test-fixtures";
import type { StatsCourse } from "@/shared/stats/types";
import type { JournalEntryView } from "@/features/journal/lib/journal-view";
import { computeStanding } from "@/features/home/lib/standing";
import { personalRecords } from "@/features/insights/lib/records";
import { submissionTiming } from "@/features/insights/lib/canvas-data";
import { crunchPenalty, examVsHomework, journalInsights, spillover } from "@/features/insights/lib/drivers";
import { scoresByWeekday } from "@/features/insights/lib/weekday";
import { gpaWaterfall, performanceByKind, pointsLost } from "@/features/insights/lib/points-lost";
import { semesterArc } from "@/features/insights/lib/trajectory";
import { improvingOrSlipping } from "@/features/insights/lib/direction";
import { entriesByWeek } from "@/features/journal/lib/journal-view";
import { cumulativeBase, focusRanking, safetyNets } from "@/features/planner/lib/next";
import { whereHeaded } from "@/features/planner/lib/outlook";

const rows = [...DEFAULT_SCALE_ROWS];

function entry(id: string, week: number, tag: string): JournalEntryView {
  const when = at(week, 1).getTime();
  return {
    id,
    number: Number(id),
    note: "n",
    tag,
    impact: null,
    courseIds: [],
    at: when,
    day: ymdInTz(new Date(when), FIXTURE_TIME_ZONE),
    endDay: null,
  };
}

/** A context as getStatisticsContext builds it, around one of the made-up semesters. */
function contextFor(courses: StatsCourse[], studentId = "student-a"): StatisticsContext {
  return {
    studentId,
    scope: "this",
    career: null,
    timeZone: FIXTURE_TIME_ZONE,
    semesters: [{ id: "fall", name: "Fall 2026", courseCount: courses.length }],
    selected: { id: "fall", name: "Fall 2026" },
    courses,
    semesterStart: courses.length ? FIXTURE_START : null,
    scaleRows: rows,
    examDates: [ymdInTz(at(6, 2), FIXTURE_TIME_ZONE)],
    examKeyDates: [],
    otherSemesters: [],
    cumulative: cumulativeBase(courses, rows, null),
    journal: [entry("1", 3, "Travel"), entry("2", 5, "Sick"), entry("3", 9, "Travel")],
    allCourses: [],
    gradesNotice: null,
    scoredCount: 0,
  };
}

/** Every cached analysis beside the same calculation done directly, uncached. */
const PAIRS: [string, (c: StatisticsContext) => unknown, (c: StatisticsContext) => unknown][] = [
  ["standing", cached.standingFor, (c) => computeStanding(c.courses, scoredOf(c))],
  ["records", cached.recordsFor, (c) => personalRecords(c.courses, scoredOf(c))],
  ["focus", cached.focusFor, (c) => focusRanking(c.courses, c.scaleRows, scoredOf(c))],
  ["safety nets", cached.safetyNetsFor, (c) => safetyNets(c.courses, scoredOf(c))],
  ["where headed", cached.headedFor, (c) => whereHeaded(c.courses, c.scaleRows, scoredOf(c))],
  ["timing", cached.timingFor, (c) => submissionTiming(c.courses, scoredOf(c))],
  ["weekday", cached.weekdayFor, (c) => scoresByWeekday(c.courses, scoredOf(c))],
  ["busy weeks", cached.crunchFor, (c) => crunchPenalty(c.courses, c.examDates, scoredOf(c))],
  ["spillover", cached.spilloverFor, (c) => spillover(c.courses, scoredOf(c))],
  ["journal", cached.journalInsightsFor, (c) => journalInsights(c.courses, c.journal, scoredOf(c))],
  ["exams vs homework", cached.examVsHomeworkFor, (c) => examVsHomework(c.courses, scoredOf(c))],
  ["GPA waterfall", cached.waterfallFor, (c) => gpaWaterfall(c.courses, c.scaleRows, scoredOf(c))],
  ["points lost", cached.pointsLostFor, (c) => pointsLost(c.courses, scoredOf(c))],
  ["by kind of work", cached.byKindFor, (c) => performanceByKind(c.courses, scoredOf(c))],
  ["semester arc", cached.arcFor, (c) => semesterArc(c.courses, c.examDates, scoredOf(c))],
  ["direction", cached.directionFor, (c) => improvingOrSlipping(c.courses, scoredOf(c))],
  ["journal by week", cached.journalByWeekFor, (c) => entriesByWeek(c.journal, scoredOf(c))],
];

const SEMESTERS: [string, () => StatsCourse[]][] = [
  ["a full semester", buildSemester],
  ["a single course", buildSingleCourseSemester],
  ["an empty semester", buildEmptySemester],
];

describe("cached statistics", () => {
  beforeEach(() => clearStatsCache());

  it("covers every analysis the module exports", () => {
    const exported = Object.entries(cached).filter(([name, v]) => typeof v === "function" && name !== "scoredOf");
    expect(exported).toHaveLength(PAIRS.length);
  });

  for (const [semester, build] of SEMESTERS) {
    describe(semester, () => {
      for (const [name, fromCache, direct] of PAIRS) {
        it(`${name}: the cached result equals the uncached one, first time and from the cache`, () => {
          const uncached = direct(contextFor(build()));
          expect(fromCache(contextFor(build()))).toEqual(uncached); // worked out
          expect(fromCache(contextFor(build()))).toEqual(uncached); // served from the cache
          expect(statsCacheInfo()).toMatchObject({ hits: 1, misses: 1 });
        });
      }
    });
  }

  it("serves the new numbers after a score changes", () => {
    const before = contextFor(buildSemester());
    const firstStanding = cached.standingFor(before);
    const firstRecords = cached.recordsFor(before);

    const changed = buildSemester();
    const item = changed[0].items.find((i) => i.score !== null && i.pointsPossible)!;
    item.score = 0;
    const after = contextFor(changed);

    expect(cached.standingFor(after)).toEqual(computeStanding(changed, scoredOf(after)));
    expect(cached.standingFor(after)).not.toEqual(firstStanding);
    expect(cached.recordsFor(after)).toEqual(personalRecords(changed, scoredOf(after)));
    expect(cached.recordsFor(after)).not.toEqual(firstRecords);
  });

  it("serves the new numbers after a journal entry is added", () => {
    const ctx = contextFor(buildSemester());
    cached.journalInsightsFor(ctx);
    const more = { ...contextFor(buildSemester()), journal: [...ctx.journal, entry("4", 7, "Sick")] };
    expect(cached.journalInsightsFor(more)).toEqual(journalInsights(more.courses, more.journal, scoredOf(more)));
  });

  it("never gives one student another's results", () => {
    const a = contextFor(buildSemester(), "student-a");
    const b = contextFor(buildSingleCourseSemester(), "student-b");
    cached.standingFor(a);
    expect(cached.standingFor(b)).toEqual(computeStanding(b.courses, scoredOf(b)));
  });
});
