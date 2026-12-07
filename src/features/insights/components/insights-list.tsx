import { Suspense } from "react";
import { StatBoxSkeleton } from "@/shared/components/stat-box";
import { getStatisticsContext, type StatisticsContext } from "@/shared/data/statistics";
import {
  arcFor,
  byKindFor,
  crunchFor,
  directionFor,
  examVsHomeworkFor,
  journalInsightsFor,
  pointsLostFor,
  recordsFor,
  spilloverFor,
  timingFor,
  waterfallFor,
  weekdayFor,
} from "@/shared/data/cached-stats";
import { earlyWarning } from "@/features/insights/lib/drivers";
import { rankInsights, strengthOfGap, type InsightInput } from "@/features/insights/lib/rank";
import { ALL_SEMESTERS, isAllSemesters } from "@/shared/stats/scope";
import { CareerStanding, CareerSummary, CareerTrends, AcrossSemestersNote } from "./career-section";
import { DriversSection } from "./drivers-section";
import { ExamsVsHomeworkSection, ExamWarningSection } from "./exam-boxes";
import { EmptyInsightsProvider } from "./empty-insights";
import { PointsLostSection } from "./points-lost-section";
import { RecordsSection } from "./records-section";
import { TrendsSection } from "./trends-section";

const ACROSS =
  "Uses every semester in the app. Transcript-only semesters have no assignments, so they aren't included.";

/** Every insight, in the "most actionable first" order that breaks ties. `only` picks the one box a section draws. */
const BOXES: { id: string; Box: (p: { semesterId: string | undefined }) => React.ReactNode; allSemesters: boolean }[] =
  [
    { id: "quiz-vs-exam", Box: (p) => <ExamWarningSection {...p} />, allSemesters: true },
    { id: "gpa-lost", Box: (p) => <PointsLostSection {...p} only="gpa-lost" />, allSemesters: true },
    {
      id: "costliest-assignments",
      Box: (p) => <PointsLostSection {...p} only="costliest-assignments" />,
      allSemesters: true,
    },
    { id: "early-submission", Box: (p) => <DriversSection {...p} only="early-submission" />, allSemesters: true },
    { id: "busy-weeks", Box: (p) => <DriversSection {...p} only="busy-weeks" />, allSemesters: true },
    { id: "exams-vs-homework", Box: (p) => <ExamsVsHomeworkSection {...p} />, allSemesters: true },
    { id: "class-spillover", Box: (p) => <DriversSection {...p} only="class-spillover" />, allSemesters: true },
    { id: "life-events", Box: (p) => <DriversSection {...p} only="life-events" />, allSemesters: true },
    { id: "day-of-week", Box: (p) => <DriversSection {...p} only="day-of-week" />, allSemesters: true },
    { id: "assignment-types", Box: (p) => <PointsLostSection {...p} only="assignment-types" />, allSemesters: true },
    {
      id: "improving-or-slipping",
      Box: (p) => <TrendsSection {...p} only="improving-or-slipping" />,
      allSemesters: false,
    },
    { id: "grade-over-time", Box: (p) => <TrendsSection {...p} only="grade-over-time" />, allSemesters: false },
    { id: "weekly-average", Box: (p) => <TrendsSection {...p} only="weekly-average" />, allSemesters: false },
    { id: "gpa-over-time", Box: (p) => <TrendsSection {...p} only="gpa-over-time" />, allSemesters: false },
    { id: "personal-bests", Box: (p) => <RecordsSection {...p} />, allSemesters: false },
  ];

const present = (takeaway: string | null | undefined) => (takeaway ? 0.5 : 0);

/** How much each insight has to say for this student: its sample, how actionable it is and how big its finding is. */
function inputsFor(ctx: StatisticsContext, now: Date): InsightInput[] {
  const early = earlyWarning(
    ctx.courses,
    ctx.examKeyDates,
    { timeZone: ctx.timeZone, semesterStart: ctx.semesterStart },
    now,
  );
  const exams = examVsHomeworkFor(ctx);
  const crunch = crunchFor(ctx);
  const spill = spilloverFor(ctx);
  const journal = journalInsightsFor(ctx);
  const timing = timingFor(ctx);
  const weekday = weekdayFor(ctx);
  const lost = pointsLostFor(ctx);
  const waterfall = waterfallFor(ctx);
  const byKind = byKindFor(ctx);
  const direction = directionFor(ctx);
  const arc = arcFor(ctx);
  const records = recordsFor(ctx);
  const avgs = timing.buckets.flatMap((b) => (b.avg === null ? [] : [b.avg]));
  const weekdayAvgs = weekday.rows.flatMap((r) => (r.avg === null || !r.solid ? [] : [r.avg]));
  const spread = (xs: number[]) => (xs.length < 2 ? 0 : Math.max(...xs) - Math.min(...xs));
  const warned = early.rows.some((r) => r.warning);
  // An exam within two weeks, in a course where exams usually land well below its quizzes and homework.
  const examSoon = early.rows.some((r) => r.daysAway !== null && r.daysAway <= 14 && (r.gap ?? 0) <= -3);
  const slipping = direction.rows.filter((r) => r.change < 0).map((r) => r.change);
  const biggestChange = Math.max(0, ...direction.rows.map((r) => Math.abs(r.change)));

  return [
    {
      id: "quiz-vs-exam",
      sample: early.sample,
      kind: "action",
      strength: warned ? 1 : Math.max(strengthOfGap(early.typicalGap), examSoon ? 0.9 : 0),
    },
    { id: "gpa-lost", sample: waterfall.sample, kind: "action", strength: present(waterfall.takeaway) },
    {
      id: "costliest-assignments",
      sample: lost.top.length > 0 ? lost.sample : 0,
      kind: "action",
      strength: present(lost.takeaway),
    },
    { id: "early-submission", sample: timing.sample, kind: "action", strength: strengthOfGap(spread(avgs)) },
    { id: "busy-weeks", sample: crunch.sample, kind: "action", strength: strengthOfGap(crunch.gap) },
    { id: "exams-vs-homework", sample: exams.sample, kind: "action", strength: strengthOfGap(exams.overall?.gap) },
    {
      id: "class-spillover",
      sample: spill.sample,
      kind: "action",
      strength: strengthOfGap(Math.max(0, ...spill.pairs.map((p) => Math.abs(p.gap)))),
    },
    {
      id: "life-events",
      sample: journal.sample,
      kind: "action",
      strength: strengthOfGap(Math.max(0, ...journal.tags.map((t) => Math.abs(t.delta)))),
    },
    { id: "day-of-week", sample: weekday.sample, kind: "action", strength: strengthOfGap(spread(weekdayAvgs)) },
    { id: "assignment-types", sample: byKind.sample, kind: "action", strength: present(byKind.takeaway) },
    {
      id: "improving-or-slipping",
      sample: direction.rows.length > 0 ? direction.sample : 0,
      kind: "context",
      strength: strengthOfGap(slipping.length ? Math.max(...slipping.map(Math.abs)) : biggestChange * 0.6),
    },
    { id: "grade-over-time", sample: ctx.scoredCount, kind: "context", strength: 0.4 },
    { id: "weekly-average", sample: ctx.scoredCount, kind: "context", strength: present(arc.takeaway) * 0.8 },
    { id: "gpa-over-time", sample: ctx.scoredCount, kind: "context", strength: 0.4 },
    { id: "personal-bests", sample: records.sample, kind: "context", strength: present(records.takeaway) * 0.8 },
  ];
}

async function RankedBoxes({ semesterId }: { semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  const all = isAllSemesters(semesterId);
  const now = new Date();
  const boxes = BOXES.filter((b) => !all || b.allSemesters);
  const allowed = new Set(boxes.map((b) => b.id));
  const ranked = rankInsights(inputsFor(ctx, now).filter((i) => allowed.has(i.id))).map((r) => r.id);
  // Insights with nothing to say, or too little data, follow in the usual order (the thin ones fold into the footer).
  const order = [...ranked, ...boxes.map((b) => b.id).filter((id) => !ranked.includes(id))];
  const byId = new Map(boxes.map((b) => [b.id, b]));
  return (
    <>
      {order.map((id) => {
        const { Box } = byId.get(id)!;
        return (
          <Suspense key={id} fallback={<StatBoxSkeleton />}>
            {Box({ semesterId })}
          </Suspense>
        );
      })}
    </>
  );
}

/**
 * Insights as one vertical list, strongest first. Each row is a numbered stat box: its finding in one line, the chart or
 * table behind "Show detail". An all-semesters view leads with the career boxes, then ranks the rest.
 */
export function InsightsList({ semesterId }: { semesterId: string | undefined }) {
  const all = isAllSemesters(semesterId);
  return (
    <div className="ranked-list mx-auto flex max-w-3xl flex-col gap-3">
      <EmptyInsightsProvider>
        {all && (
          <>
            <CareerSummary semesterId={ALL_SEMESTERS} />
            <CareerStanding semesterId={ALL_SEMESTERS} />
            <CareerTrends semesterId={ALL_SEMESTERS} />
            <AcrossSemestersNote what={ACROSS} />
          </>
        )}
        <RankedBoxes semesterId={semesterId} />
      </EmptyInsightsProvider>
    </div>
  );
}
